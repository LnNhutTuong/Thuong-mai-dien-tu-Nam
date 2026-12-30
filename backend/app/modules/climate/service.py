"""Ngưỡng môi trường theo chặng nuôi và việc đẩy xuống ThingsBoard khi lô đổi chặng."""
import logging

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError, UnprocessableError
from app.modules.audit.service import write_audit
from app.modules.batches.models import BATCH_STAGE_LABELS, BATCH_STAGE_ORDER, ProductionBatch
from app.modules.climate import client
from app.modules.climate.models import ClimateSync, StageClimateTarget
from app.modules.climate.schemas import BatchClimateOut, ClimateSyncOut, StageTargetOut, TargetValues
from app.modules.users.models import User
from app.modules.warehouses.models import Warehouse

logger = logging.getLogger(__name__)

# Theo mục môi trường của đặc tả. Trộn và hấp không phải phòng nuôi nên không có ngưỡng;
# chặng Thu hoạch không gửi gì để nhà nấm giữ nguyên ngưỡng Ra quả thể.
DEFAULT_TARGETS: dict[str, dict] = {
    "uom_soi": {"temp_min": 26, "temp_max": 30, "humidity_min": 70, "humidity_max": 80},
    "ra_qua_the": {"temp_min": 25, "temp_max": 30, "humidity_min": 85, "humidity_max": 90,
                   "co2_max": 1000, "pressure_min": 5, "pressure_max": 15},
    "say_lanh_dong_goi": {"temp_min": 20, "temp_max": 30},
}
LOG_LIMIT = 10


async def _overrides(db: AsyncSession) -> dict[str, dict]:
    return {row.stage: row.values for row in await db.scalars(select(StageClimateTarget))}


def _target_out(stage: str, overrides: dict[str, dict]) -> StageTargetOut:
    return StageTargetOut(
        stage=stage,
        stage_label=BATCH_STAGE_LABELS[stage],
        values=TargetValues(**overrides.get(stage, DEFAULT_TARGETS[stage])),
        is_default=stage not in overrides,
    )


async def list_targets(db: AsyncSession) -> list[StageTargetOut]:
    overrides = await _overrides(db)
    return [_target_out(s, overrides) for s in BATCH_STAGE_ORDER if s in DEFAULT_TARGETS]


async def set_target(
    db: AsyncSession, actor: User, stage: str, body: TargetValues, ip: str | None
) -> StageTargetOut:
    if stage not in DEFAULT_TARGETS:
        raise UnprocessableError("Chặng này không có ngưỡng môi trường")
    row = await db.get(StageClimateTarget, stage)
    before = dict(row.values) if row else dict(DEFAULT_TARGETS[stage])
    values = body.model_dump(exclude_none=True)
    if row is None:
        db.add(StageClimateTarget(stage=stage, values=values, updated_by_id=actor.id))
    else:
        row.values = values
        row.updated_by_id = actor.id
    await write_audit(db, user_id=actor.id, action="update_climate_target", entity="climate_target",
                      entity_id=stage, before=before, after=values, ip=ip)
    await db.commit()
    return _target_out(stage, {stage: values})


async def _push(db: AsyncSession, actor: User, batch: ProductionBatch, ip: str | None) -> bool:
    """Ghi một dòng nhật ký cho chặng hiện tại của lô. Trả False nếu chặng này không có ngưỡng."""
    stage = batch.status
    if stage not in DEFAULT_TARGETS:
        return False
    values = _target_out(stage, await _overrides(db)).values.model_dump(exclude_none=True)
    status, error = "simulated", None
    if client.is_live():
        warehouse = await db.get(Warehouse, batch.warehouse_id) if batch.warehouse_id else None
        # mỗi nhà nấm một khóa để lô ở nhà này không ghi đè ngưỡng của nhà khác
        key = f"nguong_{warehouse.code if warehouse else batch.batch_code}"
        try:
            await client.push_attributes({key: {"batch_code": batch.batch_code, "stage": stage, **values}})
            status = "sent"
        except client.ClimatePushError as exc:
            status, error = "failed", str(exc)[:300]
    db.add(ClimateSync(batch_id=batch.id, stage=stage, values=values, status=status,
                       error=error, created_by_id=actor.id))
    await write_audit(db, user_id=actor.id, action="sync_climate_target", entity="production_batch",
                      entity_id=str(batch.id), after={"stage": stage, "status": status}, ip=ip)
    await db.commit()
    return True


async def sync_after_stage_change(db: AsyncSession, actor: User, batch_id: int, ip: str | None) -> None:
    """Gọi sau khi lô đã đổi chặng và đã lưu. Lỗi ở đây không được làm hỏng việc chuyển chặng."""
    try:
        batch = await db.get(ProductionBatch, batch_id)
        if batch:
            await _push(db, actor, batch, ip)
    except Exception:  # noqa: BLE001 - chuyển chặng đã xong, chỉ ghi log rồi cho qua
        logger.exception("Không đồng bộ được ngưỡng môi trường cho lô %s", batch_id)
        await db.rollback()


async def batch_climate(db: AsyncSession, batch_id: int) -> BatchClimateOut:
    batch = await db.get(ProductionBatch, batch_id)
    if not batch:
        raise NotFoundError("Không tìm thấy lô sản xuất")
    stage = batch.status
    target = _target_out(stage, await _overrides(db)).values if stage in DEFAULT_TARGETS else None
    rows = (await db.execute(
        select(ClimateSync, User.full_name)
        .join(User, User.id == ClimateSync.created_by_id)
        .where(ClimateSync.batch_id == batch_id)
        .order_by(ClimateSync.id.desc())
        .limit(LOG_LIMIT)
    )).all()
    return BatchClimateOut(
        stage=stage,
        stage_label=BATCH_STAGE_LABELS.get(stage, stage),
        target=target,
        live=client.is_live(),
        syncs=[
            ClimateSyncOut(
                id=row.id, stage=row.stage, stage_label=BATCH_STAGE_LABELS.get(row.stage, row.stage),
                values=TargetValues(**row.values), status=row.status, error=row.error,
                created_by_name=name, created_at=row.created_at,
            )
            for row, name in rows
        ],
    )


async def resend(db: AsyncSession, actor: User, batch_id: int, ip: str | None) -> BatchClimateOut:
    batch = await db.get(ProductionBatch, batch_id)
    if not batch:
        raise NotFoundError("Không tìm thấy lô sản xuất")
    if not await _push(db, actor, batch, ip):
        raise UnprocessableError(f"Chặng {BATCH_STAGE_LABELS.get(batch.status, batch.status)} không có ngưỡng để gửi")
    return await batch_climate(db, batch_id)
