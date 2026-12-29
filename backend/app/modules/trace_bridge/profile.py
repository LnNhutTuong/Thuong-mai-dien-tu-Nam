"""Gom hồ sơ lô sản xuất để gửi sang Dự án 3 (FR-ERP-22).

Nạp cho nhiều lô trong một lượt để trang danh sách không phải truy vấn riêng từng lô.
Không gửi giá vốn hay đơn giá: hồ sơ truy xuất có thể được công khai.
"""
import hashlib
import json
from collections import defaultdict
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.batches.models import (
    BATCH_STAGE_LABELS,
    BATCH_STAGE_ORDER,
    ProductionBatch,
    ProductionBatchDiscard,
    ProductionBatchDryingRun,
    ProductionBatchHarvest,
    ProductionBatchItem,
    ProductionBatchStageLog,
)
from app.modules.batches.service import drying_reason, loss_rate_percent
from app.modules.inventory.cartons import TEST_PREFIX
from app.modules.inventory.models import InventoryLot, LotCarton, StockMovement
from app.modules.products.models import Product
from app.modules.users.models import User

SCHEMA_VERSION = "mgai.batch-profile.v1"


def _num(value: Decimal | None) -> str | None:
    # bỏ số 0 thừa để cùng một giá trị luôn ra cùng một chuỗi (và cùng dấu vân tay)
    return None if value is None else format(Decimal(value).normalize(), "f")


def _iso(value) -> str | None:
    return value.isoformat() if value else None


def _utc(value: datetime) -> str:
    aware = value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    return aware.astimezone(timezone.utc).isoformat(timespec="seconds")


def profile_hash(profile: dict) -> str:
    text = json.dumps(profile, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(text.encode()).hexdigest()


async def _rows_by_batch(db: AsyncSession, model, ids: list[int], *order) -> dict[int, list]:
    grouped: dict[int, list] = defaultdict(list)
    for row in await db.scalars(select(model).where(model.batch_id.in_(ids)).order_by(*order, model.id)):
        grouped[row.batch_id].append(row)
    return grouped


async def build_profiles(
    db: AsyncSession, batches: list[ProductionBatch]
) -> dict[int, tuple[dict, str | None]]:
    """batch_id -> (hồ sơ, lý do chưa được gửi hoặc None)."""
    if not batches:
        return {}
    ids = [b.id for b in batches]
    items = await _rows_by_batch(db, ProductionBatchItem, ids, ProductionBatchItem.position)
    stages = await _rows_by_batch(db, ProductionBatchStageLog, ids, ProductionBatchStageLog.changed_at)
    discards = await _rows_by_batch(db, ProductionBatchDiscard, ids, ProductionBatchDiscard.created_at)
    harvests = await _rows_by_batch(db, ProductionBatchHarvest, ids, ProductionBatchHarvest.harvest_date)
    runs = await _rows_by_batch(db, ProductionBatchDryingRun, ids, ProductionBatchDryingRun.started_date)

    assignee_ids = {b.assignee_id for b in batches if b.assignee_id}
    names = dict((await db.execute(select(User.id, User.full_name).where(User.id.in_(assignee_ids)))).all())

    # truy xuất một bước trước: lô nguyên liệu nào đã xuất cho lô sản xuất này
    sources: dict[tuple[str, int], list[dict]] = defaultdict(list)
    issued = await db.execute(
        select(StockMovement.reference_id, StockMovement.quantity, InventoryLot)
        .join(InventoryLot, InventoryLot.id == StockMovement.lot_id)
        .where(
            StockMovement.reference_type == "production_batch",
            StockMovement.reference_id.in_([b.batch_code for b in batches]),
            StockMovement.movement_type == "OUT",
        )
        .order_by(StockMovement.id)
    )
    for code, quantity, lot in issued:
        sources[code, lot.product_id].append(
            {"lot_code": lot.lot_code, "supplier_name": lot.supplier_name, "quantity": _num(quantity)}
        )

    finished = (await db.execute(
        select(InventoryLot, Product)
        .join(Product, Product.id == InventoryLot.product_id)
        .where(InventoryLot.production_batch_id.in_(ids), Product.product_type == "finished_good")
        .order_by(InventoryLot.lot_code)
    )).all()
    cartons: dict[int, list[LotCarton]] = defaultdict(list)
    for carton in await db.scalars(
        select(LotCarton).where(LotCarton.lot_id.in_([lot.id for lot, _ in finished])).order_by(LotCarton.seq)
    ):
        cartons[carton.lot_id].append(carton)
    lots: dict[int, list[dict]] = defaultdict(list)
    for lot, product in finished:
        lots[lot.production_batch_id].append({
            "lot_code": lot.lot_code,
            "sku": product.sku,
            "gtin": product.gtin,
            "product_name": product.name,
            "unit": product.unit,
            "quantity": _num(lot.initial_quantity),
            "mfg_date": _iso(lot.mfg_date),
            "expiry_date": _iso(lot.expiry_date),
            "test_codes": any(c.sscc[1:].startswith(TEST_PREFIX) for c in cartons[lot.id]),
            "cartons": [{"sscc": c.sscc, "seq": c.seq, "quantity": _num(c.quantity)} for c in cartons[lot.id]],
        })

    result: dict[int, tuple[dict, str | None]] = {}
    for b in batches:
        profile = {
            "schema": SCHEMA_VERSION,
            "batch_code": b.batch_code,
            "formula_name": b.formula_name,
            "assignee_name": names.get(b.assignee_id),
            "start_date": _iso(b.start_date),
            "actual_end_date": _iso(b.actual_end_date),
            "bag_count": b.bag_count,
            "rejected_bag_count": b.rejected_bag_count,
            "loss_percent": _num(loss_rate_percent(b)),
            "fresh_yield_kg": _num(b.fresh_yield_kg),
            "dry_yield_kg": _num(b.dry_yield_kg),
            "materials": [
                {"sku": i.sku, "name": i.product_name, "unit": i.unit,
                 "required_quantity": _num(i.required_quantity),
                 "source_lots": sources.get((b.batch_code, i.product_id), [])}
                for i in items[b.id]
            ],
            "stages": [
                {"stage": s.to_status, "name": BATCH_STAGE_LABELS.get(s.to_status, s.to_status),
                 "at": _utc(s.changed_at)}
                for s in stages[b.id]
            ],
            "discards": [
                {"date": _utc(d.created_at)[:10], "quantity": d.quantity,
                 "contaminant": d.contaminant, "shelf_row": d.shelf_row}
                for d in discards[b.id]
            ],
            "harvests": [{"date": _iso(h.harvest_date), "fresh_kg": _num(h.fresh_kg)} for h in harvests[b.id]],
            "drying_runs": [
                {"date": _iso(r.started_date), "duration_hours": _num(r.duration_hours),
                 "temperature_c": _num(r.temperature_c),
                 "final_moisture_percent": _num(r.final_moisture_percent), "dry_kg": _num(r.dry_kg)}
                for r in runs[b.id]
            ],
            "finished_lots": lots[b.id],
        }
        # chỉ thêm khi có, để hồ sơ các lô cũ đã gửi không bị tính là "có thay đổi"
        if b.strain_source:
            profile["strain_source"] = b.strain_source
        if b.status != BATCH_STAGE_ORDER[-1]:
            blocker = f"đang ở chặng {BATCH_STAGE_LABELS.get(b.status, b.status)}"
        else:
            blocker = drying_reason(
                [h.drying_run_id for h in harvests[b.id]],
                [r.final_moisture_percent for r in runs[b.id]],
                require_harvest=True,
            )
        result[b.id] = (profile, blocker)
    return result
