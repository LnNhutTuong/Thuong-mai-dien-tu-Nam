"""T05.6 — iot_bridge: mock HTTP ThingsBoard, cache 30-60s, fallback khi timeout, tóm tắt Lô, FEFO + TXNG."""
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

import httpx
import pytest
from sqlalchemy import select

from app.main import app
from app.modules.batches.models import ProductionBatch, ProductionBatchStageLog, SubstrateFormula
from app.modules.ecom_catalog.models import EcomProduct, ProductVariant
from app.modules.inventory.models import InventoryLot
from app.modules.iot_bridge.cache import JsonCache, get_cache
from app.modules.iot_bridge.models import IotBatchSnapshot
from app.modules.iot_bridge.service import TICKER_KEY
from app.modules.iot_bridge.thingsboard import ThingsBoardClient, ThingsBoardError, get_thingsboard
from app.modules.products.models import Product, ProductCategory
from app.modules.users.models import User
from app.modules.warehouses.models import Warehouse

BASE_TS = 1_700_000_000_000
LATEST = {"temperature": "27.5", "humidity": "85", "co2": "800", "hepa_pressure": "12", "ai_clean_mold": "99.2"}
SERIES_VALUE = {
    "temperature": "25", "humidity": "80", "co2": "700", "hepa_pressure": "10",
    "pt100_temperature": "121.5", "dryer_temperature": "25.0",
}
FULL_STAGES = ["phoi_tron", "hap_121", "uom_soi", "ra_qua_the", "thu_hoach", "say_lanh_dong_goi"]


class FakeThingsBoard:
    """Giả lập REST ThingsBoard bằng httpx.MockTransport (không đụng mạng thật)."""

    def __init__(self):
        self.mode = "ok"  # ok | timeout | http500 | empty
        self.calls: list[httpx.Request] = []

    def handler(self, request: httpx.Request) -> httpx.Response:
        self.calls.append(request)
        if self.mode == "timeout":
            raise httpx.ConnectTimeout("timeout", request=request)
        if self.mode == "http500":
            return httpx.Response(500, json={"message": "boom"})
        if self.mode == "empty":
            return httpx.Response(200, json={})
        params = request.url.params
        keys = params["keys"].split(",")
        if "startTs" in params:  # chuỗi thời gian
            start, interval = int(params["startTs"]), int(params["interval"])
            return httpx.Response(200, json={
                k: [{"ts": start + i * interval, "value": SERIES_VALUE[k]} for i in range(6)] for k in keys
            })
        return httpx.Response(200, json={k: [{"ts": BASE_TS, "value": LATEST[k]}] for k in keys if k in LATEST})


def _install(fake: FakeThingsBoard, **client_kwargs) -> ThingsBoardClient:
    base_url = client_kwargs.pop("base_url", "http://tb.test")
    kwargs = dict(token="tok", device_id="dev-1", timeout=2, transport=httpx.MockTransport(fake.handler))
    kwargs.update(client_kwargs)
    tb = ThingsBoardClient(base_url, **kwargs)
    fake.cache = JsonCache("")  # cache bộ nhớ, mỗi test một bản riêng
    app.dependency_overrides[get_thingsboard] = lambda: tb
    app.dependency_overrides[get_cache] = lambda: fake.cache
    return tb


@pytest.fixture
def tb():
    fake = FakeThingsBoard()
    _install(fake)
    return fake


# =============================== T05.3 Live ticker ===============================
async def test_live_ticker_reads_thingsboard_then_serves_cache(client, tb):
    r = await client.get("/api/v1/iot/live-ticker")  # public: không cần đăng nhập
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "live"
    assert body["temperature"]["value"] == 27.5 and body["temperature"]["unit"] == "°C"
    assert body["humidity"]["value"] == 85
    assert body["co2"]["value"] == 800
    assert body["hepa_pressure"]["value"] == 12 and body["hepa_pressure"]["unit"] == "Pa"
    assert body["ai_clean_mold"]["value"] == 99.2
    assert len(tb.calls) == 1
    assert tb.calls[0].headers["X-Authorization"] == "Bearer tok"

    r2 = await client.get("/api/v1/iot/live-ticker")
    assert r2.json()["status"] == "cached"
    assert r2.json()["temperature"]["value"] == 27.5
    assert len(tb.calls) == 1  # lần 2 không gọi lại ThingsBoard


async def test_live_ticker_timeout_without_history_is_unavailable_not_error(client, tb):
    tb.mode = "timeout"
    r = await client.get("/api/v1/iot/live-ticker")
    assert r.status_code == 200  # fallback an toàn: Storefront không bị sập
    body = r.json()
    assert body["status"] == "unavailable"
    assert body["temperature"]["value"] is None and body["ai_clean_mold"]["value"] is None
    assert body["message"]

    # ThingsBoard vừa lỗi -> các request ngay sau KHÔNG chờ timeout thêm lần nào nữa
    r2 = await client.get("/api/v1/iot/live-ticker")
    assert r2.json()["status"] == "unavailable"
    assert len(tb.calls) == 1


async def test_live_ticker_timeout_serves_last_good_as_stale(client, tb):
    assert (await client.get("/api/v1/iot/live-ticker")).json()["status"] == "live"
    await tb.cache.delete(TICKER_KEY)  # giả lập cache 30-60s đã hết hạn
    tb.mode = "timeout"

    r = await client.get("/api/v1/iot/live-ticker")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "stale"
    assert body["temperature"]["value"] == 27.5  # số liệu tốt gần nhất, không bịa số mới
    assert body["message"]


async def test_live_ticker_http_error_and_empty_device_are_unavailable(client, tb):
    tb.mode = "http500"
    assert (await client.get("/api/v1/iot/live-ticker")).json()["status"] == "unavailable"

    _install(tb)  # cache mới
    tb.mode = "empty"  # thiết bị chưa gửi telemetry nào
    assert (await client.get("/api/v1/iot/live-ticker")).json()["status"] == "unavailable"


async def test_live_ticker_not_configured_makes_no_http_call(client):
    fake = FakeThingsBoard()
    _install(fake, base_url="", token="", device_id="")
    r = await client.get("/api/v1/iot/live-ticker")
    assert r.status_code == 200 and r.json()["status"] == "unavailable"
    assert fake.calls == []


async def test_thingsboard_client_logs_in_and_relogins_once_on_401():
    logins: list[int] = []

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/auth/login":
            logins.append(1)
            return httpx.Response(200, json={"token": f"jwt-{len(logins)}"})
        if request.headers.get("X-Authorization") != "Bearer jwt-2":  # jwt-1 coi như đã hết hạn
            return httpx.Response(401)
        return httpx.Response(200, json={"temperature": [{"ts": BASE_TS, "value": "30"}]})

    tb = ThingsBoardClient(
        "http://tb.test", username="u", password="p", device_id="dev-1", transport=httpx.MockTransport(handler)
    )
    assert (await tb.latest(["temperature", "humidity"])) == {"temperature": (BASE_TS, 30.0), "humidity": None}
    assert len(logins) == 2

    # token tĩnh bị 401 -> báo lỗi luôn, không vòng lặp đăng nhập
    bad = ThingsBoardClient(
        "http://tb.test", token="x", device_id="d", transport=httpx.MockTransport(lambda r: httpx.Response(401))
    )
    with pytest.raises(ThingsBoardError):
        await bad.latest(["temperature"])


# =============================== T05.4 Tóm tắt IoT theo Lô ===============================
async def _new_batch(s, admin_id: int, code: str, reached: list[str] | None = None, actual_end: date | None = None):
    f = SubstrateFormula(name="CT test", base_bag_count=100)
    s.add(f)
    await s.flush()
    b = ProductionBatch(
        batch_code=code, formula_id=f.id, formula_name=f.name, bag_count=100,
        status=(reached or ["phoi_tron"])[-1], start_date=date(2026, 1, 1), actual_end_date=actual_end,
        created_by_id=admin_id,
    )
    s.add(b)
    await s.flush()
    t0 = datetime(2026, 1, 1, tzinfo=UTC)
    for i, stage in enumerate(reached or []):
        s.add(ProductionBatchStageLog(
            batch_id=b.id, from_status=reached[i - 1] if i else None, to_status=stage,
            changed_by_id=admin_id, changed_at=t0 + timedelta(days=i),
        ))
    await s.flush()
    return b


async def _admin_id(s) -> int:
    return await s.scalar(select(User.id).where(User.email == "admin@test.vn"))


async def _make_batch(session_factory, code, reached, actual_end=None):
    async with session_factory() as s:
        await _new_batch(s, await _admin_id(s), code, reached, actual_end)
        await s.commit()


async def _snapshots(session_factory):
    async with session_factory() as s:
        return list((await s.scalars(select(IotBatchSnapshot).order_by(IotBatchSnapshot.stage))).all())


async def test_batch_summary_completed_batch_snapshots_and_sha256(client, tb, session_factory):
    await _make_batch(session_factory, "VCD-2026-050", FULL_STAGES, actual_end=date(2026, 1, 10))

    r = await client.get("/api/v1/iot/batches/VCD-2026-050/summary")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["batch_code"] == "VCD-2026-050"
    assert body["complete"] is True
    assert len(body["sha256"]) == 64
    assert body["trace_url"] == "https://trace.mekonggreenai.vn/VCD-2026-050"
    stages = {s["stage"]: s for s in body["stages"]}
    assert list(stages) == ["uom_soi", "ra_qua_the", "hap_pt100", "say_lanh"]
    for s in stages.values():
        assert s["status"] == "completed" and s["final"] is True and s["source"] == "thingsboard"
        assert len(s["sha256"]) == 64 and s["verified"] is True
    assert {m["key"] for m in stages["uom_soi"]["series"]} == {"temperature", "humidity", "co2", "hepa_pressure"}
    assert stages["hap_pt100"]["target_celsius"] == 121.0
    assert stages["hap_pt100"]["minutes_at_target"] == 30  # 6 điểm x 5 phút, đều >= 120°C
    assert stages["hap_pt100"]["series"][0]["max"] == 121.5
    say_lanh = stages["say_lanh"]
    assert say_lanh["target_celsius"] == 25.0
    # Chặng dài ~5 ngày -> khoảng lấy mẫu = cửa sổ / 300 điểm (> 5 phút); cả 6 điểm giả lập đều đạt 25°C
    window_ms = (
        datetime.fromisoformat(say_lanh["window_end"]) - datetime.fromisoformat(say_lanh["window_start"])
    ).total_seconds() * 1000
    interval_ms = max(5 * 60 * 1000, -(-int(window_ms) // 300))
    assert say_lanh["minutes_at_target"] == round(6 * interval_ms / 60000)
    assert len(await _snapshots(session_factory)) == 4

    # Lần 2: đọc từ snapshot đã chốt, KHÔNG gọi lại ThingsBoard, sha256 giữ nguyên
    calls_before = len(tb.calls)
    r2 = await client.get("/api/v1/iot/batches/VCD-2026-050/summary")
    assert len(tb.calls) == calls_before
    again = {s["stage"]: s for s in r2.json()["stages"]}
    assert r2.json()["sha256"] == body["sha256"]
    for code, s in again.items():
        assert s["source"] == "snapshot" and s["verified"] is True and s["sha256"] == stages[code]["sha256"]


async def test_batch_summary_detects_tampered_snapshot(client, tb, session_factory):
    await _make_batch(session_factory, "VCD-2026-051", FULL_STAGES, actual_end=date(2026, 1, 10))
    await client.get("/api/v1/iot/batches/VCD-2026-051/summary")

    async with session_factory() as s:  # sửa lén 1 điểm đo trong snapshot hấp PT100
        snap = await s.scalar(select(IotBatchSnapshot).where(IotBatchSnapshot.stage == "hap_pt100"))
        payload = {**snap.payload, "series": {k: [list(p) for p in v] for k, v in snap.payload["series"].items()}}
        payload["series"]["pt100_temperature"][0][1] = 90.0
        snap.payload = payload
        await s.commit()

    stages = {s["stage"]: s for s in (await client.get("/api/v1/iot/batches/VCD-2026-051/summary")).json()["stages"]}
    assert stages["hap_pt100"]["verified"] is False
    assert stages["uom_soi"]["verified"] is True


async def test_batch_summary_in_progress_stage_is_not_frozen(client, tb, session_factory):
    await _make_batch(session_factory, "VCD-2026-052", ["phoi_tron", "hap_121", "uom_soi"])

    r = await client.get("/api/v1/iot/batches/VCD-2026-052/summary")
    assert r.status_code == 200
    body = r.json()
    stages = {s["stage"]: s for s in body["stages"]}
    assert stages["hap_pt100"]["status"] == "completed" and stages["hap_pt100"]["final"] is True
    assert stages["uom_soi"]["status"] == "in_progress" and stages["uom_soi"]["final"] is False
    assert stages["uom_soi"]["sha256"] is None  # chặng đang chạy chưa có dấu vân tay
    assert stages["ra_qua_the"]["status"] == "not_started" and stages["say_lanh"]["status"] == "not_started"
    assert body["complete"] is False
    assert [s.stage for s in await _snapshots(session_factory)] == ["hap_pt100"]  # chỉ chặng đã kết thúc được chốt


async def test_batch_summary_thingsboard_timeout_degrades_gracefully(client, tb, session_factory):
    await _make_batch(session_factory, "VCD-2026-053", FULL_STAGES, actual_end=date(2026, 1, 10))
    tb.mode = "timeout"

    r = await client.get("/api/v1/iot/batches/VCD-2026-053/summary")
    assert r.status_code == 200
    body = r.json()
    assert body["complete"] is False and body["sha256"] is None
    assert all(s["status"] == "unavailable" and s["message"] for s in body["stages"])
    assert await _snapshots(session_factory) == []  # không chốt snapshot rỗng

    tb.mode = "empty"  # ThingsBoard sống nhưng không có số liệu trong khoảng chặng
    r2 = await client.get("/api/v1/iot/batches/VCD-2026-053/summary")
    assert all(s["status"] == "unavailable" for s in r2.json()["stages"])
    assert await _snapshots(session_factory) == []


async def test_batch_summary_unknown_batch_is_404(client, tb):
    r = await client.get("/api/v1/iot/batches/KHONG-TON-TAI/summary")
    assert r.status_code == 404


# =============================== T05.5 FEFO + TXNG ở Chi tiết SP ===============================
async def _setup_product(session_factory, default_batch_code: str | None = None):
    async with session_factory() as s:
        admin_id = await _admin_id(s)
        cat = ProductCategory(code="SL", name="Sấy lạnh")
        s.add(cat)
        await s.flush()
        sku = Product(sku="VCD-100G", name="Nấm 100g", category_id=cat.id, unit="hộp", product_type="finished_good")
        wh = Warehouse(code="TP", name="Kho thành phẩm", kind="finished_goods")
        s.add_all([sku, wh])
        await s.flush()
        ep = EcomProduct(
            category_id=cat.id, name="Nấm Vân Chi Đỏ Sấy Lạnh", slug="nam-van-chi-do-say-lanh",
            default_batch_code=default_batch_code, is_published=True, certifications=[], images=[],
        )
        s.add(ep)
        await s.flush()
        s.add(ProductVariant(
            ecom_product_id=ep.id, product_id=sku.id, pack_label="Hộp 100g", weight_grams=100,
            retail_price=Decimal("450000"), b2b_tiers=[],
        ))
        await s.commit()
        return admin_id, sku.id, wh.id


async def _add_lot(s, *, admin_id, sku_id, wh_id, code, batch_code, expiry: date, qty, reserved=0):
    batch = await _new_batch(s, admin_id, batch_code)
    s.add(InventoryLot(
        lot_code=code, product_id=sku_id, warehouse_id=wh_id, production_batch_id=batch.id,
        initial_quantity=Decimal(qty), quantity_on_hand=Decimal(qty), reserved_quantity=Decimal(reserved),
        received_date=date(2026, 1, 1), expiry_date=expiry, created_by_id=admin_id,
    ))


async def test_product_detail_picks_fefo_batch_with_trace_url(client, session_factory):
    admin_id, sku_id, wh_id = await _setup_product(session_factory, default_batch_code="VCD-2026-999")
    today = datetime.now(UTC).date()
    async with session_factory() as s:
        kw = dict(admin_id=admin_id, sku_id=sku_id, wh_id=wh_id)
        await _add_lot(s, **kw, code="L-HETHAN", batch_code="VCD-2026-001", expiry=today - timedelta(days=5), qty=10)
        await _add_lot(s, **kw, code="L-DAGIU", batch_code="VCD-2026-002", expiry=today + timedelta(days=30), qty=5, reserved=5)
        await _add_lot(s, **kw, code="L-XA", batch_code="VCD-2026-003", expiry=today + timedelta(days=90), qty=8, reserved=2)
        await _add_lot(s, **kw, code="L-GAN", batch_code="VCD-2026-004", expiry=today + timedelta(days=60), qty=4)
        await s.commit()

    r = await client.get("/api/v1/ecom/products/nam-van-chi-do-say-lanh")
    assert r.status_code == 200, r.text
    t = r.json()["traceability"]
    # Bỏ qua lô hết hạn & lô đã giữ hết hàng -> chọn lô HSD gần nhất còn tồn khả dụng
    assert t["source"] == "fefo"
    assert t["batch_code"] == "VCD-2026-004" and t["lot_code"] == "L-GAN"
    assert t["expiry_date"] == (today + timedelta(days=60)).isoformat()
    assert Decimal(str(t["available_quantity"])) == Decimal("10")  # 6 (L-XA) + 4 (L-GAN)
    assert t["trace_url"] == "https://trace.mekonggreenai.vn/VCD-2026-004"

    # API danh sách không kèm traceability (nhẹ cho trang chủ)
    listing = (await client.get("/api/v1/ecom/products")).json()
    assert listing[0]["traceability"] is None


async def test_product_detail_falls_back_to_default_batch_or_none(client, session_factory):
    await _setup_product(session_factory, default_batch_code="VCD-2026-012")
    r = await client.get("/api/v1/ecom/products/nam-van-chi-do-say-lanh")  # chưa có lô tồn nào
    t = r.json()["traceability"]
    assert t["source"] == "default" and t["batch_code"] == "VCD-2026-012"
    assert t["lot_code"] is None and t["available_quantity"] is None
    assert t["trace_url"] == "https://trace.mekonggreenai.vn/VCD-2026-012"

    async with session_factory() as s:
        ep = await s.scalar(select(EcomProduct))
        ep.default_batch_code = None
        await s.commit()
    r2 = await client.get("/api/v1/ecom/products/nam-van-chi-do-say-lanh")
    assert r2.status_code == 200 and r2.json()["traceability"] is None
