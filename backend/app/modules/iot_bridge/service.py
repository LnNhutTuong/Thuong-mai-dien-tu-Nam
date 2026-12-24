import hashlib
import json
import logging
import math
from dataclasses import dataclass
from datetime import UTC, datetime, time as dtime
from urllib.parse import quote

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import NotFoundError
from app.modules.batches.models import BATCH_STAGE_ORDER, ProductionBatch, ProductionBatchStageLog
from app.modules.iot_bridge.cache import JsonCache
from app.modules.iot_bridge.models import IotBatchSnapshot
from app.modules.iot_bridge.schemas import (
    BatchIotSummaryOut,
    LiveTickerOut,
    MetricSeries,
    SeriesPoint,
    StageSummary,
    TickerMetric,
)
from app.modules.iot_bridge.thingsboard import Point, ThingsBoardClient, ThingsBoardError

log = logging.getLogger("app.iot_bridge")

# ---------------- Cấu hình khóa telemetry trên ThingsBoard (đổi tên key ở ĐÚNG 1 chỗ này) ----------------
TICKER_METRICS: dict[str, tuple[str, str]] = {
    # key telemetry: (nhãn hiển thị, đơn vị)
    "temperature": ("Nhiệt độ", "°C"),
    "humidity": ("Độ ẩm", "%"),
    "co2": ("CO₂", "ppm"),
    "hepa_pressure": ("Áp suất HEPA", "Pa"),
    "ai_clean_mold": ("AI Sạch mốc", "%"),
}

TICKER_KEY = "iot:live_ticker"
TICKER_LAST_GOOD_KEY = "iot:live_ticker:last_good"
TICKER_FAIL_KEY = "iot:live_ticker:fail"
LAST_GOOD_TTL = 24 * 3600  # số liệu tốt gần nhất giữ 24h để làm fallback
FAIL_TTL = 10  # ThingsBoard vừa lỗi -> 10s sau đó khỏi gọi lại, tránh dồn request chờ timeout


def build_trace_url(batch_code: str) -> str:
    """URL hồ sơ truy xuất nguồn gốc (TXNG - Dự án 3) của 1 lô."""
    return f"{settings.trace_base_url.rstrip('/')}/{quote(batch_code, safe='')}"


def _aware(dt: datetime) -> datetime:
    # SQLite trả datetime naive; Postgres trả aware -> chuẩn hóa về UTC
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


def _ms(dt: datetime) -> int:
    return int(_aware(dt).timestamp() * 1000)


def _from_ms(ms: int) -> datetime:
    return datetime.fromtimestamp(ms / 1000, tz=UTC)


# =============================== T05.3: Live ticker ===============================
def _build_ticker(latest: dict[str, Point | None] | None, status: str, message: str | None = None) -> LiveTickerOut:
    metrics: dict[str, TickerMetric] = {}
    newest: int | None = None
    for key, (label, unit) in TICKER_METRICS.items():
        point = (latest or {}).get(key)
        if point:
            metrics[key] = TickerMetric(label=label, unit=unit, value=point[1], ts=_from_ms(point[0]))
            newest = max(newest or 0, point[0])
        else:
            metrics[key] = TickerMetric(label=label, unit=unit)
    return LiveTickerOut(
        status=status,  # type: ignore[arg-type]
        updated_at=_from_ms(newest) if newest else None,
        message=message,
        **metrics,
    )


async def get_live_ticker(tb: ThingsBoardClient, cache: JsonCache) -> LiveTickerOut:
    """Luồng: cache 30-60s -> ThingsBoard -> số liệu tốt gần nhất (stale) -> unavailable. Không bao giờ ném lỗi."""
    cached = await cache.get(TICKER_KEY)
    if cached:
        return LiveTickerOut(**{**cached, "status": "cached"})

    if not await cache.get(TICKER_FAIL_KEY):
        try:
            latest = await tb.latest(list(TICKER_METRICS))
            if not any(latest.values()):
                raise ThingsBoardError("Thiết bị chưa gửi telemetry nào")
        except ThingsBoardError as exc:
            log.warning("Live ticker: ThingsBoard lỗi: %s", exc)
            await cache.set(TICKER_FAIL_KEY, {"failed": True}, FAIL_TTL)
        else:
            live = _build_ticker(latest, "live")
            data = live.model_dump(mode="json")
            await cache.set(TICKER_KEY, data, settings.iot_cache_ttl_seconds)
            await cache.set(TICKER_LAST_GOOD_KEY, data, LAST_GOOD_TTL)
            return live

    last_good = await cache.get(TICKER_LAST_GOOD_KEY)
    if last_good:
        return LiveTickerOut(
            **{**last_good, "status": "stale", "message": "Hệ thống SCADA tạm thời chưa phản hồi, đang hiển thị số liệu gần nhất"}
        )
    return _build_ticker(None, "unavailable", "Chưa có số liệu từ hệ thống SCADA")


# =============================== T05.4: Tóm tắt IoT theo Lô ===============================
@dataclass(frozen=True)
class StageDef:
    code: str  # mã chặng IoT trả ra API
    batch_stage: str  # chặng tương ứng trong production_batches (BATCH_STAGES)
    label: str
    metrics: tuple[tuple[str, str, str], ...]  # (key telemetry, nhãn, đơn vị)
    target: float | None = None
    target_mode: str = "min"  # min: đạt khi >= target - tolerance | band: |v - target| <= tolerance
    tolerance: float = 0.0


_CLIMATE = (
    ("temperature", "Nhiệt độ", "°C"),
    ("humidity", "Độ ẩm", "%"),
    ("co2", "CO₂", "ppm"),
    ("hepa_pressure", "Áp suất HEPA", "Pa"),
)
STAGE_DEFS: tuple[StageDef, ...] = (
    StageDef("uom_soi", "uom_soi", "Vi khí hậu ươm sợi", _CLIMATE),
    StageDef("ra_qua_the", "ra_qua_the", "Vi khí hậu ra quả thể", _CLIMATE),
    StageDef(
        "hap_pt100", "hap_121", "Hấp tiệt trùng PT100 121°C",
        (("pt100_temperature", "Nhiệt độ PT100", "°C"),), target=121.0, target_mode="min", tolerance=1.0,
    ),
    StageDef(
        "say_lanh", "say_lanh_dong_goi", "Đường cong sấy lạnh 25°C",
        (("dryer_temperature", "Nhiệt độ sấy lạnh", "°C"),), target=25.0, target_mode="band", tolerance=2.0,
    ),
)
POINT_LIMIT = 300
MIN_INTERVAL_MS = 5 * 60 * 1000


def compute_sha256(payload: dict) -> str:
    """Băm payload chuẩn hóa (khóa sắp xếp, không khoảng trắng) -> ổn định giữa các lần lưu/đọc."""
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _stage_end(order_started: dict[str, datetime], stage: str, actual_end_date) -> datetime | None:
    idx = BATCH_STAGE_ORDER.index(stage)
    for nxt in BATCH_STAGE_ORDER[idx + 1 :]:
        if nxt in order_started:
            return order_started[nxt]
    if idx == len(BATCH_STAGE_ORDER) - 1 and actual_end_date:
        return datetime.combine(actual_end_date, dtime(23, 59, 59), tzinfo=UTC)
    return None


async def _fetch_payload(
    tb: ThingsBoardClient, d: StageDef, batch_code: str, start: datetime, end: datetime
) -> dict | None:
    start_ms, end_ms = _ms(start), max(_ms(end), _ms(start) + 1)
    interval = max(MIN_INTERVAL_MS, math.ceil((end_ms - start_ms) / POINT_LIMIT))
    keys = [k for k, _, _ in d.metrics]
    data = await tb.series(keys, start_ms, end_ms, interval, POINT_LIMIT)
    if not any(data.get(k) for k in keys):
        return None
    return {
        "batch_code": batch_code,
        "stage": d.code,
        "window_start_ms": start_ms,
        "window_end_ms": end_ms,
        "interval_ms": interval,
        "series": {k: [[ts, v] for ts, v in data.get(k, [])] for k in keys},
    }


def _minutes_at_target(d: StageDef, payload: dict) -> int | None:
    if d.target is None:
        return None
    primary = d.metrics[0][0]
    ok = 0
    for _, value in payload["series"].get(primary, []):
        if d.target_mode == "min":
            ok += value >= d.target - d.tolerance
        else:
            ok += abs(value - d.target) <= d.tolerance
    return round(ok * payload["interval_ms"] / 60000)


def _series_out(d: StageDef, payload: dict) -> list[MetricSeries]:
    out: list[MetricSeries] = []
    for key, label, unit in d.metrics:
        pts = payload["series"].get(key, [])
        values = [v for _, v in pts]
        out.append(
            MetricSeries(
                key=key, label=label, unit=unit,
                min=min(values) if values else None,
                max=max(values) if values else None,
                avg=round(sum(values) / len(values), 2) if values else None,
                points=[SeriesPoint(ts=_from_ms(ts), value=v) for ts, v in pts],
            )
        )
    return out


def _empty_stage(d: StageDef, status: str, message: str | None = None) -> StageSummary:
    return StageSummary(stage=d.code, label=d.label, status=status, target_celsius=d.target, message=message)  # type: ignore[arg-type]


async def get_batch_iot_summary(db: AsyncSession, tb: ThingsBoardClient, batch_code: str) -> BatchIotSummaryOut:
    code = batch_code.strip()
    batch = await db.scalar(select(ProductionBatch).where(ProductionBatch.batch_code == code))
    if not batch:
        raise NotFoundError("Không tìm thấy lô sản xuất")
    # Tách ra giá trị thuần: sau db.commit() (lưu snapshot) ORM object bị expire, không được đụng lại.
    batch_id, code, actual_end = batch.id, batch.batch_code, batch.actual_end_date

    logs = (
        await db.execute(
            select(ProductionBatchStageLog.to_status, ProductionBatchStageLog.changed_at)
            .where(ProductionBatchStageLog.batch_id == batch_id)
            .order_by(ProductionBatchStageLog.changed_at, ProductionBatchStageLog.id)
        )
    ).all()
    started: dict[str, datetime] = {}
    for to_status, changed_at in logs:
        started.setdefault(to_status, _aware(changed_at))

    snap_rows = (await db.execute(select(IotBatchSnapshot).where(IotBatchSnapshot.batch_code == code))).scalars().all()
    snaps = {s.stage: (s.payload, s.sha256) for s in snap_rows}

    now = datetime.now(UTC)
    stages: list[StageSummary] = []
    for d in STAGE_DEFS:
        start = started.get(d.batch_stage)
        if start is None:
            stages.append(_empty_stage(d, "not_started", "Lô chưa tới chặng này"))
            continue
        end = _stage_end(started, d.batch_stage, actual_end)
        final = end is not None
        window = dict(window_start=start, window_end=end or now, target_celsius=d.target)

        if final and d.code in snaps:  # snapshot đã chốt -> không gọi lại ThingsBoard
            payload, stored_sha = snaps[d.code]
            stages.append(
                StageSummary(
                    stage=d.code, label=d.label, status="completed", final=True, source="snapshot",
                    sha256=stored_sha, verified=compute_sha256(payload) == stored_sha,
                    minutes_at_target=_minutes_at_target(d, payload), series=_series_out(d, payload), **window,
                )
            )
            continue

        try:
            payload = await _fetch_payload(tb, d, code, start, end or now)
        except ThingsBoardError as exc:
            log.warning("Batch %s/%s: ThingsBoard lỗi: %s", code, d.code, exc)
            stages.append(_empty_stage(d, "unavailable", "Hệ thống SCADA tạm thời chưa phản hồi"))
            continue
        if payload is None:
            stages.append(_empty_stage(d, "unavailable", "Chưa có dữ liệu cảm biến trong khoảng thời gian của chặng"))
            continue

        sha: str | None = None
        verified: bool | None = None
        if final:  # chặng đã kết thúc -> chốt snapshot bất biến
            sha = compute_sha256(payload)
            verified = True
            db.add(
                IotBatchSnapshot(
                    production_batch_id=batch_id, batch_code=code, stage=d.code, payload=payload,
                    sha256=sha, source="thingsboard", window_start=start, window_end=end,
                )
            )
            try:
                await db.commit()
            except IntegrityError:  # request khác vừa chốt trước -> bỏ qua, dùng dữ liệu vừa đọc
                await db.rollback()
        stages.append(
            StageSummary(
                stage=d.code, label=d.label, status="completed" if final else "in_progress", final=final,
                source="thingsboard", sha256=sha, verified=verified,
                minutes_at_target=_minutes_at_target(d, payload), series=_series_out(d, payload), **window,
            )
        )

    hashes = [f"{s.stage}:{s.sha256}" for s in stages if s.sha256]
    return BatchIotSummaryOut(
        batch_code=code,
        generated_at=now,
        complete=all(s.status == "completed" for s in stages),
        sha256=hashlib.sha256("\n".join(hashes).encode()).hexdigest() if hashes else None,
        trace_url=build_trace_url(code),
        stages=stages,
    )
