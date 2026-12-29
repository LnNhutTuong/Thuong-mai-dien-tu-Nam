import base64
import binascii
import hashlib
import logging
import uuid
from datetime import date
from decimal import Decimal

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError, NotFoundError, UnprocessableError
from app.core.locks import BATCH_CODE, get_for_update, xact_lock
from app.core.storage import get_storage
from app.modules.audit.service import write_audit
from app.modules.batches.models import (
    BATCH_STAGE_LABELS,
    BATCH_STAGE_ORDER,
    CONTAMINANT_LABELS,
    DRY_TEMP_MAX_C,
    DRY_TEMP_MIN_C,
    FINAL_MOISTURE_LIMIT_PERCENT,
    HARVEST_STAGES,
    LOSS_WARNING_PERCENT,
    ProductionBatch,
    ProductionBatchDiscard,
    ProductionBatchDryingRun,
    ProductionBatchHarvest,
    ProductionBatchItem,
    ProductionBatchStageLog,
    SubstrateFormula,
    SubstrateFormulaItem,
)
from app.modules.inventory.models import InventoryLot, StockMovement
from app.modules.batches.schemas import (
    BatchAdvanceIn,
    BatchAssigneeOption,
    BatchBinOption,
    BatchCreateIn,
    BatchDiscardIn,
    BatchDiscardOut,
    BatchDiscardPhotoOut,
    BatchDryingRunIn,
    BatchDryingRunOut,
    BatchHarvestIn,
    BatchHarvestOut,
    BatchFormOptionsOut,
    BatchItemOut,
    BatchStageLogOut,
    BatchUpdateIn,
    BatchWarehouseOption,
    FormulaProductOut,
    ProductionBatchOut,
    SubstrateFormulaIn,
    SubstrateFormulaOut,
)
from app.modules.products.models import Product
from app.modules.users.models import User
from app.modules.warehouses.models import Bin, Warehouse


def _snapshot(formula: SubstrateFormula, items: list[SubstrateFormulaItem]) -> dict:
    return {
        "id": formula.id,
        "name": formula.name,
        "base_bag_count": formula.base_bag_count,
        "items": [
            {"product_id": item.product_id, "quantity": str(item.quantity), "position": item.position}
            for item in items
        ],
    }


async def _formula_items(db: AsyncSession, formula_id: int) -> list[tuple[SubstrateFormulaItem, Product]]:
    rows = await db.execute(
        select(SubstrateFormulaItem, Product)
        .join(Product, Product.id == SubstrateFormulaItem.product_id)
        .where(SubstrateFormulaItem.formula_id == formula_id)
        .order_by(SubstrateFormulaItem.position)
    )
    return list(rows.all())


def _formula_out(
    formula: SubstrateFormula, rows: list[tuple[SubstrateFormulaItem, Product]]
) -> SubstrateFormulaOut:
    return SubstrateFormulaOut(
        id=formula.id,
        name=formula.name,
        base_bag_count=formula.base_bag_count,
        items=[
            {
                "id": item.id,
                "product_id": product.id,
                "sku": product.sku,
                "product_name": product.name,
                "unit": product.unit,
                "quantity": item.quantity,
                "position": item.position,
            }
            for item, product in rows
        ],
    )


async def _get_formula(db: AsyncSession, formula_id: int) -> SubstrateFormula:
    formula = await db.get(SubstrateFormula, formula_id)
    if not formula:
        raise NotFoundError("Không tìm thấy công thức BOM")
    return formula


async def _validate_products(db: AsyncSession, body: SubstrateFormulaIn) -> None:
    products = (
        await db.scalars(select(Product).where(Product.id.in_([item.product_id for item in body.items])))
    ).all()
    by_id = {product.id: product for product in products}
    missing_ids = [item.product_id for item in body.items if item.product_id not in by_id]
    if missing_ids:
        raise UnprocessableError(f"Không tìm thấy hàng hóa ID: {', '.join(map(str, missing_ids))}")
    inactive = [product.sku for product in products if not product.is_active]
    if inactive:
        raise UnprocessableError(f"Hàng hóa đã ngưng sử dụng: {', '.join(inactive)}")
    invalid_types = [
        product.sku for product in products
        if product.product_type not in ("substrate_material", "spawn_supply")
    ]
    if invalid_types:
        raise UnprocessableError(
            "Công thức phôi chỉ nhận nguyên liệu cơ chất và vật tư phôi: " + ", ".join(invalid_types)
        )


async def list_formulas(db: AsyncSession) -> list[SubstrateFormulaOut]:
    formulas = (
        await db.scalars(select(SubstrateFormula).order_by(SubstrateFormula.name, SubstrateFormula.id))
    ).all()
    rows_by_formula: dict[int, list[tuple[SubstrateFormulaItem, Product]]] = {}
    if formulas:
        for item, product in await db.execute(
            select(SubstrateFormulaItem, Product)
            .join(Product, Product.id == SubstrateFormulaItem.product_id)
            .where(SubstrateFormulaItem.formula_id.in_([f.id for f in formulas]))
            .order_by(SubstrateFormulaItem.position)
        ):
            rows_by_formula.setdefault(item.formula_id, []).append((item, product))
    return [_formula_out(f, rows_by_formula.get(f.id, [])) for f in formulas]


async def list_formula_products(db: AsyncSession) -> list[FormulaProductOut]:
    products = (
        await db.scalars(
            select(Product)
            .where(
                Product.is_active.is_(True),
                Product.product_type.in_(("substrate_material", "spawn_supply")),
            )
            .order_by(Product.sku)
        )
    ).all()
    return [
        FormulaProductOut(id=p.id, sku=p.sku, name=p.name, unit=p.unit, product_type=p.product_type)
        for p in products
    ]


async def get_formula(db: AsyncSession, formula_id: int) -> SubstrateFormulaOut:
    formula = await _get_formula(db, formula_id)
    return _formula_out(formula, await _formula_items(db, formula.id))


async def create_formula(
    db: AsyncSession, actor: User, body: SubstrateFormulaIn, ip: str | None
) -> SubstrateFormulaOut:
    await _validate_products(db, body)
    formula = SubstrateFormula(name=body.name.strip(), base_bag_count=body.base_bag_count)
    db.add(formula)
    try:
        await db.flush()
        for position, item in enumerate(body.items):
            db.add(SubstrateFormulaItem(
                formula_id=formula.id,
                product_id=item.product_id,
                quantity=item.quantity,
                position=position,
            ))
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Không thể tạo công thức BOM do dữ liệu liên quan bị trùng hoặc thay đổi")
    rows = await _formula_items(db, formula.id)
    await write_audit(
        db, user_id=actor.id, action="create_substrate_formula", entity="substrate_formula",
        entity_id=str(formula.id), after=_snapshot(formula, [item for item, _ in rows]), ip=ip,
    )
    await db.commit()
    return _formula_out(formula, rows)


async def update_formula(
    db: AsyncSession, actor: User, formula_id: int, body: SubstrateFormulaIn, ip: str | None
) -> SubstrateFormulaOut:
    formula = await _get_formula(db, formula_id)
    before_rows = await _formula_items(db, formula.id)
    before = _snapshot(formula, [item for item, _ in before_rows])
    await _validate_products(db, body)
    formula.name = body.name.strip()
    formula.base_bag_count = body.base_bag_count
    try:
        await db.execute(delete(SubstrateFormulaItem).where(SubstrateFormulaItem.formula_id == formula.id))
        for position, item in enumerate(body.items):
            db.add(SubstrateFormulaItem(
                formula_id=formula.id,
                product_id=item.product_id,
                quantity=item.quantity,
                position=position,
            ))
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Không thể cập nhật công thức BOM do dữ liệu liên quan bị thay đổi")
    rows = await _formula_items(db, formula.id)
    await write_audit(
        db, user_id=actor.id, action="update_substrate_formula", entity="substrate_formula",
        entity_id=str(formula.id), before=before,
        after=_snapshot(formula, [item for item, _ in rows]), ip=ip,
    )
    await db.commit()
    return _formula_out(formula, rows)


async def delete_formula(db: AsyncSession, actor: User, formula_id: int, ip: str | None) -> None:
    formula = await _get_formula(db, formula_id)
    rows = await _formula_items(db, formula.id)
    before = _snapshot(formula, [item for item, _ in rows])
    await db.execute(delete(SubstrateFormulaItem).where(SubstrateFormulaItem.formula_id == formula.id))
    await db.delete(formula)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Công thức đang được Lô sản xuất sử dụng nên không thể xóa")
    await write_audit(
        db, user_id=actor.id, action="delete_substrate_formula", entity="substrate_formula",
        entity_id=str(formula_id), before=before, ip=ip,
    )
    await db.commit()


def _batch_snapshot(batch: ProductionBatch) -> dict:
    return {
        "id": batch.id,
        "batch_code": batch.batch_code,
        "formula_id": batch.formula_id,
        "strain_source": batch.strain_source,
        "bag_count": batch.bag_count,
        "rejected_bag_count": batch.rejected_bag_count,
        "status": batch.status,
        "warehouse_id": batch.warehouse_id,
        "bin_id": batch.bin_id,
        "assignee_id": batch.assignee_id,
        "start_date": batch.start_date.isoformat(),
        "expected_end_date": batch.expected_end_date.isoformat() if batch.expected_end_date else None,
        "actual_end_date": batch.actual_end_date.isoformat() if batch.actual_end_date else None,
        "fresh_yield_kg": str(batch.fresh_yield_kg) if batch.fresh_yield_kg is not None else None,
        "dry_yield_kg": str(batch.dry_yield_kg) if batch.dry_yield_kg is not None else None,
        "note": batch.note,
    }


async def _get_batch(db: AsyncSession, batch_id: int, *, lock: bool = False) -> ProductionBatch:
    batch = await (
        get_for_update(db, ProductionBatch, batch_id) if lock else db.get(ProductionBatch, batch_id)
    )
    if not batch:
        raise NotFoundError("Không tìm thấy lô sản xuất")
    return batch


async def _next_batch_code(db: AsyncSession, year: int) -> str:
    await xact_lock(db, BATCH_CODE)
    prefix = f"VCD-{year}-"
    codes = list(
        (
            await db.scalars(
                select(ProductionBatch.batch_code).where(ProductionBatch.batch_code.like(f"{prefix}%"))
            )
        ).all()
    )
    # Mã đã từng xuất kho (lô cũ đã bị xóa) không được cấp lại
    codes += (
        await db.scalars(
            select(StockMovement.reference_id).where(
                StockMovement.reference_type == "production_batch",
                StockMovement.reference_id.like(f"{prefix}%"),
            )
        )
    ).all()
    max_seq = 0
    for code in codes:
        suffix = code[len(prefix):]
        if suffix.isdigit():
            max_seq = max(max_seq, int(suffix))
    return f"{prefix}{max_seq + 1:03d}"


async def _validate_batch_refs(
    db: AsyncSession,
    warehouse_id: int | None,
    bin_id: int | None,
    assignee_id: int | None,
) -> None:
    if bin_id is not None and warehouse_id is None:
        raise UnprocessableError("Phải chọn kho trước khi chọn vị trí kệ")
    if warehouse_id is not None:
        wh = await db.get(Warehouse, warehouse_id)
        if not wh or not wh.is_active:
            raise UnprocessableError("Kho đã chọn không tồn tại hoặc đã ngưng sử dụng")
    if bin_id is not None:
        b = await db.get(Bin, bin_id)
        if not b or not b.is_active or b.warehouse_id != warehouse_id:
            raise UnprocessableError("Vị trí kệ không hợp lệ hoặc không thuộc kho đã chọn")
    if assignee_id is not None:
        u = await db.get(User, assignee_id)
        if not u or not u.is_active:
            raise UnprocessableError("Người phụ trách không tồn tại hoặc đã ngưng sử dụng")


_IN_CHUNK = 1000


async def _build_batch_out(db: AsyncSession, batch: ProductionBatch) -> ProductionBatchOut:
    return (await _build_batches_out(db, [batch]))[0]


async def _by_id(db: AsyncSession, model, ids: set[int]) -> dict:
    if not ids:
        return {}
    return {row.id: row for row in await db.scalars(select(model).where(model.id.in_(ids)))}


async def _build_batches_out(
    db: AsyncSession, batches: list[ProductionBatch]
) -> list[ProductionBatchOut]:
    """Nạp BOM, nhật ký chặng, kho, kệ, người phụ trách cho cả danh sách trong vài truy vấn."""
    items: dict[int, list[ProductionBatchItem]] = {}
    logs: dict[int, list[tuple[ProductionBatchStageLog, str]]] = {}
    issued: set[str] = set()
    discards: dict[int, list[tuple[ProductionBatchDiscard, str]]] = {}
    harvests: dict[int, list[tuple[ProductionBatchHarvest, str]]] = {}
    runs: dict[int, list[tuple[ProductionBatchDryingRun, str]]] = {}
    for start in range(0, len(batches), _IN_CHUNK):
        chunk = batches[start:start + _IN_CHUNK]
        ids = [b.id for b in chunk]
        for row in await db.scalars(
            select(ProductionBatchItem)
            .where(ProductionBatchItem.batch_id.in_(ids))
            .order_by(ProductionBatchItem.position)
        ):
            items.setdefault(row.batch_id, []).append(row)
        for log, name in await db.execute(
            select(ProductionBatchStageLog, User.full_name)
            .join(User, User.id == ProductionBatchStageLog.changed_by_id)
            .where(ProductionBatchStageLog.batch_id.in_(ids))
            .order_by(ProductionBatchStageLog.id)
        ):
            logs.setdefault(log.batch_id, []).append((log, name))
        for discard, name in await db.execute(
            select(ProductionBatchDiscard, User.full_name)
            .join(User, User.id == ProductionBatchDiscard.created_by_id)
            .where(ProductionBatchDiscard.batch_id.in_(ids))
            .order_by(ProductionBatchDiscard.id.desc())
        ):
            discards.setdefault(discard.batch_id, []).append((discard, name))
        for harvest, name in await db.execute(
            select(ProductionBatchHarvest, User.full_name)
            .join(User, User.id == ProductionBatchHarvest.created_by_id)
            .where(ProductionBatchHarvest.batch_id.in_(ids))
            .order_by(ProductionBatchHarvest.harvest_date, ProductionBatchHarvest.id)
        ):
            harvests.setdefault(harvest.batch_id, []).append((harvest, name))
        for run, name in await db.execute(
            select(ProductionBatchDryingRun, User.full_name)
            .join(User, User.id == ProductionBatchDryingRun.created_by_id)
            .where(ProductionBatchDryingRun.batch_id.in_(ids))
            .order_by(ProductionBatchDryingRun.id)
        ):
            runs.setdefault(run.batch_id, []).append((run, name))
        issued.update(
            await db.scalars(
                select(StockMovement.reference_id)
                .where(
                    StockMovement.reference_type == "production_batch",
                    StockMovement.reference_id.in_([b.batch_code for b in chunk]),
                    StockMovement.movement_type == "OUT",
                )
                .distinct()
            )
        )
    warehouses = await _by_id(db, Warehouse, {b.warehouse_id for b in batches if b.warehouse_id})
    bins = await _by_id(db, Bin, {b.bin_id for b in batches if b.bin_id})
    users = await _by_id(db, User, {b.assignee_id for b in batches if b.assignee_id})
    return [
        _batch_out(
            batch,
            items.get(batch.id, []),
            logs.get(batch.id, []),
            warehouses.get(batch.warehouse_id),
            bins.get(batch.bin_id),
            users.get(batch.assignee_id),
            batch.batch_code in issued,
            discards.get(batch.id, []),
            harvests.get(batch.id, []),
            runs.get(batch.id, []),
        )
        for batch in batches
    ]


def loss_rate_percent(batch: ProductionBatch) -> Decimal:
    if not batch.bag_count:
        return Decimal("0.00")
    return (Decimal(batch.rejected_bag_count) * 100 / Decimal(batch.bag_count)).quantize(Decimal("0.01"))


def _drying_run_out(run: ProductionBatchDryingRun, name: str, fresh_kg: Decimal) -> BatchDryingRunOut:
    return BatchDryingRunOut(
        id=run.id,
        started_date=run.started_date,
        duration_hours=run.duration_hours,
        temperature_c=run.temperature_c,
        final_moisture_percent=run.final_moisture_percent,
        fresh_kg=fresh_kg,
        dry_kg=run.dry_kg,
        fresh_to_dry_ratio=(fresh_kg / run.dry_kg).quantize(Decimal("0.01")),
        temperature_ok=DRY_TEMP_MIN_C <= run.temperature_c <= DRY_TEMP_MAX_C,
        moisture_ok=run.final_moisture_percent < FINAL_MOISTURE_LIMIT_PERCENT,
        note=run.note,
        created_by_name=name,
    )


def _batch_out(
    batch, items, log_rows, wh, b, assignee, materials_issued, discard_rows, harvest_rows, run_rows
) -> ProductionBatchOut:
    return ProductionBatchOut(
        id=batch.id,
        batch_code=batch.batch_code,
        formula_id=batch.formula_id,
        formula_name=batch.formula_name,
        strain_source=batch.strain_source,
        bag_count=batch.bag_count,
        rejected_bag_count=batch.rejected_bag_count,
        active_bag_count=max(0, batch.bag_count - batch.rejected_bag_count),
        loss_rate_percent=loss_rate_percent(batch),
        # so bằng số nguyên để 3,004% vẫn tính là vượt, còn đúng 3% thì không
        loss_warning=batch.rejected_bag_count * 100 > batch.bag_count * LOSS_WARNING_PERCENT,
        status=batch.status,
        status_label=BATCH_STAGE_LABELS.get(batch.status, batch.status),
        warehouse_id=batch.warehouse_id,
        warehouse_name=wh.name if wh else None,
        bin_id=batch.bin_id,
        bin_code=b.code if b else None,
        assignee_id=batch.assignee_id,
        assignee_name=assignee.full_name if assignee else None,
        start_date=batch.start_date,
        expected_end_date=batch.expected_end_date,
        actual_end_date=batch.actual_end_date,
        fresh_yield_kg=batch.fresh_yield_kg,
        dry_yield_kg=batch.dry_yield_kg,
        note=batch.note,
        materials_issued=materials_issued,
        created_by_id=batch.created_by_id,
        created_at=batch.created_at,
        updated_at=batch.updated_at,
        items=[
            BatchItemOut(
                id=it.id,
                product_id=it.product_id,
                sku=it.sku,
                product_name=it.product_name,
                unit=it.unit,
                base_quantity=it.base_quantity,
                required_quantity=it.required_quantity,
                position=it.position,
            )
            for it in items
        ],
        stage_logs=[
            BatchStageLogOut(
                id=log.id,
                from_status=log.from_status,
                to_status=log.to_status,
                changed_by_id=log.changed_by_id,
                changed_by_name=full_name,
                changed_at=log.changed_at,
                rejected_bags=log.rejected_bags,
                note=log.note,
            )
            for log, full_name in log_rows
        ],
        discards=[
            BatchDiscardOut(
                id=d.id,
                quantity=d.quantity,
                contaminant=d.contaminant,
                contaminant_label=CONTAMINANT_LABELS.get(d.contaminant, d.contaminant),
                shelf_row=d.shelf_row,
                note=d.note,
                created_by_name=full_name,
                created_at=d.created_at,
            )
            for d, full_name in discard_rows
        ],
        harvests=[
            BatchHarvestOut(
                id=h.id,
                harvest_date=h.harvest_date,
                fresh_kg=h.fresh_kg,
                note=h.note,
                drying_run_id=h.drying_run_id,
                created_by_name=full_name,
            )
            for h, full_name in harvest_rows
        ],
        drying_runs=[
            _drying_run_out(
                run, full_name, sum((h.fresh_kg for h, _ in harvest_rows if h.drying_run_id == run.id), Decimal("0"))
            )
            for run, full_name in run_rows
        ],
    )


async def get_batch_form_options(db: AsyncSession) -> BatchFormOptionsOut:
    warehouses = (
        await db.scalars(select(Warehouse).where(Warehouse.is_active.is_(True)).order_by(Warehouse.code))
    ).all()
    bins = (
        await db.scalars(select(Bin).where(Bin.is_active.is_(True)).order_by(Bin.code))
    ).all()
    users = (
        await db.scalars(select(User).where(User.is_active.is_(True)).order_by(User.full_name))
    ).all()
    return BatchFormOptionsOut(
        warehouses=[BatchWarehouseOption(id=w.id, code=w.code, name=w.name) for w in warehouses],
        bins=[BatchBinOption(id=b.id, warehouse_id=b.warehouse_id, code=b.code) for b in bins],
        assignees=[BatchAssigneeOption(id=u.id, full_name=u.full_name, email=u.email) for u in users],
    )


async def list_batches(db: AsyncSession, status: str | None = None) -> list[ProductionBatchOut]:
    q = select(ProductionBatch).order_by(ProductionBatch.id.desc())
    if status:
        q = q.where(ProductionBatch.status == status)
    batches = (await db.scalars(q)).all()
    return await _build_batches_out(db, list(batches))


async def get_batch(db: AsyncSession, batch_id: int) -> ProductionBatchOut:
    batch = await _get_batch(db, batch_id)
    return await _build_batch_out(db, batch)


async def create_batch(
    db: AsyncSession, actor: User, body: BatchCreateIn, ip: str | None
) -> ProductionBatchOut:
    formula = await _get_formula(db, body.formula_id)
    formula_rows = await _formula_items(db, formula.id)
    if not formula_rows:
        raise UnprocessableError("Công thức BOM chưa có nguyên liệu")

    today = date.today()
    start_dt = body.start_date or today
    if start_dt > today:
        raise UnprocessableError("Ngày bắt đầu không được lớn hơn ngày hôm nay")
    if body.expected_end_date and body.expected_end_date <= start_dt:
        raise UnprocessableError("Ngày dự kiến hoàn thành phải sau ngày bắt đầu")

    await _validate_batch_refs(db, body.warehouse_id, body.bin_id, body.assignee_id)
    batch_code = await _next_batch_code(db, start_dt.year)

    batch = ProductionBatch(
        batch_code=batch_code,
        formula_id=formula.id,
        formula_name=formula.name,
        strain_source=body.strain_source,
        bag_count=body.bag_count,
        rejected_bag_count=0,
        status=BATCH_STAGE_ORDER[0],
        warehouse_id=body.warehouse_id,
        bin_id=body.bin_id,
        assignee_id=body.assignee_id,
        start_date=start_dt,
        expected_end_date=body.expected_end_date,
        note=body.note.strip() if body.note else None,
        created_by_id=actor.id,
    )
    db.add(batch)
    try:
        await db.flush()
        scale = Decimal(body.bag_count) / Decimal(formula.base_bag_count)
        for item, product in formula_rows:
            required_qty = (item.quantity * scale).quantize(Decimal("0.000001"))
            db.add(ProductionBatchItem(
                batch_id=batch.id,
                product_id=product.id,
                sku=product.sku,
                product_name=product.name,
                unit=product.unit,
                base_quantity=item.quantity,
                required_quantity=required_qty,
                position=item.position,
            ))
        db.add(ProductionBatchStageLog(
            batch_id=batch.id,
            from_status=None,
            to_status=BATCH_STAGE_ORDER[0],
            changed_by_id=actor.id,
            rejected_bags=0,
            note="Khởi tạo lô sản xuất",
        ))
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Không thể tạo lô sản xuất do trùng mã lô hoặc dữ liệu liên quan thay đổi")

    await write_audit(
        db, user_id=actor.id, action="create_production_batch", entity="production_batch",
        entity_id=str(batch.id), after=_batch_snapshot(batch), ip=ip,
    )
    await db.commit()
    await db.refresh(batch)
    return await _build_batch_out(db, batch)


async def update_batch(
    db: AsyncSession, actor: User, batch_id: int, body: BatchUpdateIn, ip: str | None
) -> ProductionBatchOut:
    batch = await _get_batch(db, batch_id, lock=True)
    today = date.today()
    if body.expected_end_date and body.expected_end_date <= batch.start_date:
        raise UnprocessableError("Ngày dự kiến hoàn thành phải sau ngày bắt đầu")
    if body.actual_end_date:
        if body.actual_end_date < batch.start_date:
            raise UnprocessableError("Ngày hoàn thành thực tế không được nhỏ hơn ngày bắt đầu")
        if body.actual_end_date > today:
            raise UnprocessableError("Ngày hoàn thành thực tế không được lớn hơn ngày hôm nay")

    await _validate_batch_refs(db, body.warehouse_id, body.bin_id, body.assignee_id)
    fresh_locked, dry_locked = await _computed_yields(db, batch, body.fresh_yield_kg, body.dry_yield_kg)
    before = _batch_snapshot(batch)

    if body.strain_source is not None and body.strain_source.strip():
        batch.strain_source = body.strain_source.strip()
    batch.warehouse_id = body.warehouse_id
    batch.bin_id = body.bin_id
    batch.assignee_id = body.assignee_id
    batch.expected_end_date = body.expected_end_date
    batch.actual_end_date = body.actual_end_date
    # không gửi trường sản lượng thì giữ nguyên số đang có
    if not fresh_locked and "fresh_yield_kg" in body.model_fields_set:
        batch.fresh_yield_kg = body.fresh_yield_kg
    if not dry_locked and "dry_yield_kg" in body.model_fields_set:
        batch.dry_yield_kg = body.dry_yield_kg
    batch.note = body.note.strip() if body.note else None

    await db.flush()
    await write_audit(
        db, user_id=actor.id, action="update_production_batch", entity="production_batch",
        entity_id=str(batch.id), before=before, after=_batch_snapshot(batch), ip=ip,
    )
    await db.commit()
    await db.refresh(batch)
    return await _build_batch_out(db, batch)


async def advance_batch_stage(
    db: AsyncSession, actor: User, batch_id: int, body: BatchAdvanceIn, ip: str | None
) -> ProductionBatchOut:
    batch = await _get_batch(db, batch_id, lock=True)
    idx = BATCH_STAGE_ORDER.index(batch.status)
    if idx >= len(BATCH_STAGE_ORDER) - 1:
        raise UnprocessableError("Lô đã hoàn thành chặng cuối")

    expected_next = BATCH_STAGE_ORDER[idx + 1]
    if body.to_status != expected_next:
        raise UnprocessableError(
            f"Chỉ được chuyển tuần tự sang chặng tiếp theo: {BATCH_STAGE_LABELS[expected_next]}"
        )
    if batch.rejected_bag_count + body.rejected_bags > batch.bag_count:
        raise UnprocessableError("Tổng số bịch loại không được vượt quá số bịch ban đầu của lô")
    await _computed_yields(db, batch, body.fresh_yield_kg, body.dry_yield_kg)
    if expected_next == "say_lanh_dong_goi":
        reason = await drying_blocker(db, batch.id, require_harvest=True)
        if reason:
            raise UnprocessableError(f"Chưa chuyển chặng được: {reason}")

    before = _batch_snapshot(batch)
    from_status = batch.status
    batch.status = expected_next
    batch.rejected_bag_count += body.rejected_bags
    if body.fresh_yield_kg is not None:
        batch.fresh_yield_kg = body.fresh_yield_kg
    if body.dry_yield_kg is not None:
        batch.dry_yield_kg = body.dry_yield_kg
    if expected_next == BATCH_STAGE_ORDER[-1]:
        today = date.today()
        actual_dt = body.actual_end_date or today
        if actual_dt < batch.start_date:
            raise UnprocessableError("Ngày hoàn thành thực tế không được nhỏ hơn ngày bắt đầu")
        if actual_dt > today:
            raise UnprocessableError("Ngày hoàn thành thực tế không được lớn hơn ngày hôm nay")
        batch.actual_end_date = actual_dt

    db.add(ProductionBatchStageLog(
        batch_id=batch.id,
        from_status=from_status,
        to_status=expected_next,
        changed_by_id=actor.id,
        rejected_bags=body.rejected_bags,
        note=body.note.strip() if body.note else None,
    ))
    await db.flush()
    await write_audit(
        db, user_id=actor.id, action="advance_production_batch", entity="production_batch",
        entity_id=str(batch.id), before=before, after=_batch_snapshot(batch), ip=ip,
    )
    await db.commit()
    await db.refresh(batch)
    return await _build_batch_out(db, batch)


async def delete_batch(db: AsyncSession, actor: User, batch_id: int, ip: str | None) -> None:
    batch = await _get_batch(db, batch_id, lock=True)
    issued = await db.scalar(
        select(StockMovement.id)
        .where(
            StockMovement.reference_type == "production_batch",
            StockMovement.reference_id == batch.batch_code,
            StockMovement.movement_type == "OUT",
        )
        .limit(1)
    )
    if issued is not None:
        raise ConflictError(
            f"Lô {batch.batch_code} đã xuất kho nguyên liệu nên không thể xóa"
        )
    received = await db.scalar(
        select(InventoryLot.id).where(InventoryLot.production_batch_id == batch.id).limit(1)
    )
    if received is not None:
        raise ConflictError(
            f"Lô {batch.batch_code} đã có thành phẩm nhập kho nên không thể xóa"
        )
    before = _batch_snapshot(batch)
    photo_keys = (await db.scalars(
        select(ProductionBatchDiscard.photo_key).where(
            ProductionBatchDiscard.batch_id == batch.id, ProductionBatchDiscard.photo_key.is_not(None)
        )
    )).all()
    try:
        await db.delete(batch)
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Lô sản xuất đang được dữ liệu khác tham chiếu nên không thể xóa")
    await write_audit(
        db, user_id=actor.id, action="delete_production_batch", entity="production_batch",
        entity_id=str(batch_id), before=before, ip=ip,
    )
    await db.commit()
    await _remove_photos(photo_keys)


# ---------------- FR-ERP-05: hủy bịch nhiễm ----------------
_MAX_PHOTO_BYTES = 3 * 1024 * 1024
_PHOTO_EXTENSIONS = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
logger = logging.getLogger(__name__)


async def _remove_photos(keys) -> None:
    """Dọn file sau khi database đã xong. Lỗi ở đây chỉ để lại file thừa nên không làm hỏng thao tác."""
    for key in keys:
        try:
            await get_storage().remove(key)
        except Exception:
            logger.warning("Chưa xóa được ảnh %s trên MinIO", key, exc_info=True)


def _decode_photo(data: str) -> tuple[bytes, str]:
    """Giải mã ảnh và nhận loại theo nội dung thật, không tin tên file hay loại trình duyệt gửi lên."""
    try:
        raw = base64.b64decode(data, validate=True)
    except (binascii.Error, ValueError):
        raise UnprocessableError("Ảnh gửi lên không đọc được")
    if len(raw) > _MAX_PHOTO_BYTES:
        raise UnprocessableError("Ảnh quá lớn (tối đa 3 MB)")
    if raw.startswith(b"\xff\xd8\xff"):
        return raw, "image/jpeg"
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return raw, "image/png"
    if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return raw, "image/webp"
    raise UnprocessableError("Chỉ nhận ảnh JPG, PNG hoặc WEBP")


def _discard_snapshot(d: ProductionBatchDiscard) -> dict:
    return {
        "discard_id": d.id,
        "quantity": d.quantity,
        "contaminant": d.contaminant,
        "shelf_row": d.shelf_row,
        "note": d.note,
        "photo_sha256": d.photo_sha256,
    }


async def record_discard(
    db: AsyncSession, actor: User, batch_id: int, body: BatchDiscardIn, ip: str | None
) -> ProductionBatchOut:
    photo, photo_type = _decode_photo(body.photo_base64)
    # Đẩy ảnh lên trước khi khóa lô để không giữ khóa trong lúc chờ mạng
    photo_key = f"batch-discards/{batch_id}/{uuid.uuid4().hex}.{_PHOTO_EXTENSIONS[photo_type]}"
    await get_storage().put(photo_key, photo, photo_type)
    try:
        batch = await _get_batch(db, batch_id, lock=True)
        remaining = batch.bag_count - batch.rejected_bag_count
        if body.quantity > remaining:
            raise UnprocessableError(f"Lô chỉ còn {remaining} bịch, không thể hủy {body.quantity}")

        before = _batch_snapshot(batch)
        batch.rejected_bag_count += body.quantity
        discard = ProductionBatchDiscard(
            batch_id=batch.id,
            quantity=body.quantity,
            contaminant=body.contaminant,
            shelf_row=body.shelf_row,
            note=body.note.strip() if body.note else None,
            photo_key=photo_key,
            photo_type=photo_type,
            photo_sha256=hashlib.sha256(photo).hexdigest(),
            created_by_id=actor.id,
        )
        db.add(discard)
        await db.flush()
        await write_audit(
            db, user_id=actor.id, action="record_batch_discard", entity="production_batch",
            entity_id=str(batch.id), before=before,
            after={**_batch_snapshot(batch), "discard": _discard_snapshot(discard)}, ip=ip,
        )
        await db.commit()
    except Exception:
        await db.rollback()
        await _remove_photos([photo_key])  # phiếu không lưu được thì không để ảnh mồ côi
        raise
    await db.refresh(batch)
    return await _build_batch_out(db, batch)


async def delete_discard(db: AsyncSession, actor: User, discard_id: int, ip: str | None) -> ProductionBatchOut:
    """Xóa phiếu ghi nhầm và trả lại số bịch. Người có quyền xóa lô mới làm được, có ghi audit."""
    batch_id = await db.scalar(
        select(ProductionBatchDiscard.batch_id).where(ProductionBatchDiscard.id == discard_id)
    )
    if batch_id is None:
        raise NotFoundError("Không tìm thấy phiếu hủy")
    batch = await _get_batch(db, batch_id, lock=True)
    # Đọc lại sau khi đã khóa lô: hai người cùng xóa thì chỉ trừ một lần
    discard = await db.scalar(
        select(ProductionBatchDiscard).where(ProductionBatchDiscard.id == discard_id)
    )
    if discard is None:
        raise NotFoundError("Không tìm thấy phiếu hủy")

    before = {**_batch_snapshot(batch), "discard": _discard_snapshot(discard)}
    batch.rejected_bag_count = max(0, batch.rejected_bag_count - discard.quantity)
    photo_key = discard.photo_key
    await db.delete(discard)
    await db.flush()
    await write_audit(
        db, user_id=actor.id, action="delete_batch_discard", entity="production_batch",
        entity_id=str(batch.id), before=before, after=_batch_snapshot(batch), ip=ip,
    )
    await db.commit()
    if photo_key:
        await _remove_photos([photo_key])
    await db.refresh(batch)
    return await _build_batch_out(db, batch)


async def revert_stage_rejection(db: AsyncSession, actor: User, log_id: int, ip: str | None) -> ProductionBatchOut:
    """Trả lại số bịch loại nhập nhầm lúc chuyển chặng. Dòng lịch sử vẫn giữ, chỉ số bịch loại về 0."""
    batch_id = await db.scalar(
        select(ProductionBatchStageLog.batch_id).where(ProductionBatchStageLog.id == log_id)
    )
    if batch_id is None:
        raise NotFoundError("Không tìm thấy lịch sử chuyển chặng")
    batch = await _get_batch(db, batch_id, lock=True)
    # Đọc sau khi đã khóa lô: hai người cùng bấm thì chỉ trả một lần
    log = await db.scalar(select(ProductionBatchStageLog).where(ProductionBatchStageLog.id == log_id))
    if log is None or not log.rejected_bags:
        raise ConflictError("Lần chuyển chặng này không còn bịch loại nào để trả lại")

    count = log.rejected_bags
    before = {**_batch_snapshot(batch), "stage_log_id": log.id, "stage_rejected_bags": count}
    batch.rejected_bag_count = max(0, batch.rejected_bag_count - count)
    log.rejected_bags = 0
    note = f"Đã trả lại {count} bịch loại ghi nhầm"
    log.note = f"{log.note} · {note}"[:500] if log.note else note
    await db.flush()
    await write_audit(
        db, user_id=actor.id, action="revert_stage_rejection", entity="production_batch",
        entity_id=str(batch.id), before=before, after=_batch_snapshot(batch), ip=ip,
    )
    await db.commit()
    await db.refresh(batch)
    return await _build_batch_out(db, batch)


async def get_discard_photo(db: AsyncSession, discard_id: int) -> BatchDiscardPhotoOut:
    row = (
        await db.execute(
            select(
                ProductionBatchDiscard.photo_key, ProductionBatchDiscard.photo, ProductionBatchDiscard.photo_type
            ).where(ProductionBatchDiscard.id == discard_id)
        )
    ).first()
    if row is None:
        raise NotFoundError("Không tìm thấy phiếu hủy")
    data = await get_storage().get(row.photo_key) if row.photo_key else row.photo
    if not data:
        raise NotFoundError("Phiếu này không có ảnh")
    return BatchDiscardPhotoOut(content_type=row.photo_type, photo_base64=base64.b64encode(data).decode())


# ---------------- FR-ERP-06: thu hoạch và sấy lạnh ----------------
async def _computed_yields(
    db: AsyncSession, batch: ProductionBatch, fresh: Decimal | None, dry: Decimal | None
) -> tuple[bool, bool]:
    """Lô đã có phiếu hái / mẻ sấy thì sản lượng tổng do phiếu quyết định, không nhập tay được."""
    has_harvest = await db.scalar(
        select(ProductionBatchHarvest.id).where(ProductionBatchHarvest.batch_id == batch.id).limit(1)
    ) is not None
    has_run = await db.scalar(
        select(ProductionBatchDryingRun.id).where(ProductionBatchDryingRun.batch_id == batch.id).limit(1)
    ) is not None
    if has_harvest and fresh is not None and fresh != batch.fresh_yield_kg:
        raise UnprocessableError("Sản lượng tươi được tính từ các phiếu hái, không sửa tay được")
    if has_run and dry is not None and dry != batch.dry_yield_kg:
        raise UnprocessableError("Sản lượng khô được tính từ các mẻ sấy, không sửa tay được")
    return has_harvest, has_run


def drying_reason(
    run_ids: list[int | None], moistures: list[Decimal], *, require_harvest: bool
) -> str | None:
    """Như drying_blocker, cho nơi đã nạp sẵn đợt hái và mẻ sấy của lô."""
    if not run_ids:
        return "chưa ghi đợt hái nào" if require_harvest else None
    waiting = sum(1 for run_id in run_ids if run_id is None)
    if waiting:
        return f"còn {waiting} đợt hái chưa sấy"
    if any(value >= FINAL_MOISTURE_LIMIT_PERCENT for value in moistures):
        return f"có mẻ sấy độ ẩm cuối chưa dưới {FINAL_MOISTURE_LIMIT_PERCENT}%"
    return None


async def drying_blocker(db: AsyncSession, batch_id: int, *, require_harvest: bool) -> str | None:
    """Lý do lô chưa được coi là sấy xong; None nghĩa là đạt."""
    run_ids = (await db.scalars(
        select(ProductionBatchHarvest.drying_run_id).where(ProductionBatchHarvest.batch_id == batch_id)
    )).all()
    moistures = (await db.scalars(
        select(ProductionBatchDryingRun.final_moisture_percent).where(ProductionBatchDryingRun.batch_id == batch_id)
    )).all()
    return drying_reason(run_ids, moistures, require_harvest=require_harvest)


async def _total(db: AsyncSession, column, batch_id_column, batch_id: int) -> Decimal | None:
    values = (await db.scalars(select(column).where(batch_id_column == batch_id))).all()
    return sum(values, Decimal("0")) if values else None


async def _refresh_fresh_total(db: AsyncSession, batch: ProductionBatch) -> None:
    batch.fresh_yield_kg = await _total(
        db, ProductionBatchHarvest.fresh_kg, ProductionBatchHarvest.batch_id, batch.id
    )


async def _refresh_dry_total(db: AsyncSession, batch: ProductionBatch) -> None:
    batch.dry_yield_kg = await _total(
        db, ProductionBatchDryingRun.dry_kg, ProductionBatchDryingRun.batch_id, batch.id
    )


async def _harvest_batch(db: AsyncSession, batch_id: int) -> ProductionBatch:
    batch = await _get_batch(db, batch_id, lock=True)
    if batch.status not in HARVEST_STAGES:
        raise UnprocessableError("Chỉ ghi thu hoạch và sấy khi lô đã tới chặng Thu hoạch")
    return batch


async def _finish_yield_change(
    db: AsyncSession, actor: User, batch: ProductionBatch, action: str, before: dict, detail: dict, ip: str | None
) -> ProductionBatchOut:
    await db.flush()
    await write_audit(
        db, user_id=actor.id, action=action, entity="production_batch", entity_id=str(batch.id),
        before=before, after={**_batch_snapshot(batch), **detail}, ip=ip,
    )
    await db.commit()
    await db.refresh(batch)
    return await _build_batch_out(db, batch)


def _harvest_snapshot(h: ProductionBatchHarvest) -> dict:
    return {"harvest_id": h.id, "harvest_date": h.harvest_date.isoformat(), "fresh_kg": str(h.fresh_kg), "note": h.note}


def _run_snapshot(r: ProductionBatchDryingRun) -> dict:
    return {
        "drying_run_id": r.id,
        "started_date": r.started_date.isoformat(),
        "duration_hours": str(r.duration_hours),
        "temperature_c": str(r.temperature_c),
        "final_moisture_percent": str(r.final_moisture_percent),
        "dry_kg": str(r.dry_kg),
        "note": r.note,
    }


async def record_harvest(
    db: AsyncSession, actor: User, batch_id: int, body: BatchHarvestIn, ip: str | None
) -> ProductionBatchOut:
    batch = await _harvest_batch(db, batch_id)
    today = date.today()
    harvest_date = body.harvest_date or today
    if harvest_date < batch.start_date or harvest_date > today:
        raise UnprocessableError("Ngày hái phải từ ngày bắt đầu lô đến hôm nay")

    before = _batch_snapshot(batch)
    note = (body.note or "").strip() or None
    # Cùng ngày hái mà đợt còn chờ sấy thì cộng dồn. Đợt đã sấy giữ nguyên để không lệch tỷ lệ tươi/khô.
    harvest = await db.scalar(
        select(ProductionBatchHarvest)
        .where(
            ProductionBatchHarvest.batch_id == batch.id,
            ProductionBatchHarvest.harvest_date == harvest_date,
            ProductionBatchHarvest.drying_run_id.is_(None),
        )
        .order_by(ProductionBatchHarvest.id)
        .limit(1)
        .execution_options(populate_existing=True)
    )
    if harvest is None:
        harvest = ProductionBatchHarvest(
            batch_id=batch.id, harvest_date=harvest_date, fresh_kg=body.fresh_kg,
            note=note, created_by_id=actor.id,
        )
        db.add(harvest)
    else:
        harvest.fresh_kg += body.fresh_kg
        if note:
            harvest.note = "; ".join(filter(None, [harvest.note, note]))[:500]
    await db.flush()
    await _refresh_fresh_total(db, batch)
    return await _finish_yield_change(
        db, actor, batch, "record_batch_harvest", before,
        {"harvest": _harvest_snapshot(harvest), "added_kg": str(body.fresh_kg), "added_note": note}, ip,
    )


async def delete_harvest(db: AsyncSession, actor: User, harvest_id: int, ip: str | None) -> ProductionBatchOut:
    batch_id = await db.scalar(
        select(ProductionBatchHarvest.batch_id).where(ProductionBatchHarvest.id == harvest_id)
    )
    if batch_id is None:
        raise NotFoundError("Không tìm thấy phiếu hái")
    batch = await _get_batch(db, batch_id, lock=True)
    harvest = await db.scalar(select(ProductionBatchHarvest).where(ProductionBatchHarvest.id == harvest_id))
    if harvest is None:
        raise NotFoundError("Không tìm thấy phiếu hái")
    if harvest.drying_run_id is not None:
        raise ConflictError("Đợt hái này đã đưa vào mẻ sấy, hãy xóa mẻ sấy trước")

    before = {**_batch_snapshot(batch), "harvest": _harvest_snapshot(harvest)}
    await db.delete(harvest)
    await db.flush()
    await _refresh_fresh_total(db, batch)
    return await _finish_yield_change(db, actor, batch, "delete_batch_harvest", before, {}, ip)


async def record_drying_run(
    db: AsyncSession, actor: User, batch_id: int, body: BatchDryingRunIn, ip: str | None
) -> ProductionBatchOut:
    batch = await _harvest_batch(db, batch_id)
    ids = set(body.harvest_ids)
    harvests = (await db.scalars(
        select(ProductionBatchHarvest).where(
            ProductionBatchHarvest.batch_id == batch.id, ProductionBatchHarvest.id.in_(ids)
        )
    )).all()
    if len(harvests) != len(ids):
        raise UnprocessableError("Có đợt hái không thuộc lô này")
    if any(h.drying_run_id is not None for h in harvests):
        raise ConflictError("Có đợt hái đã được sấy ở mẻ khác, hãy tải lại trang")
    if body.started_date > date.today() or body.started_date < max(h.harvest_date for h in harvests):
        raise UnprocessableError("Ngày sấy phải từ ngày hái của các đợt đã chọn đến hôm nay")
    fresh = sum((h.fresh_kg for h in harvests), Decimal("0"))
    if body.dry_kg > fresh:
        raise UnprocessableError(f"Khối lượng khô không thể lớn hơn khối lượng tươi ({fresh} kg)")

    before = _batch_snapshot(batch)
    run = ProductionBatchDryingRun(
        batch_id=batch.id, started_date=body.started_date, duration_hours=body.duration_hours,
        temperature_c=body.temperature_c, final_moisture_percent=body.final_moisture_percent,
        dry_kg=body.dry_kg, note=body.note.strip() if body.note else None, created_by_id=actor.id,
    )
    db.add(run)
    await db.flush()
    for harvest in harvests:
        harvest.drying_run_id = run.id
    await db.flush()
    await _refresh_dry_total(db, batch)
    return await _finish_yield_change(
        db, actor, batch, "record_batch_drying", before,
        {"drying_run": {**_run_snapshot(run), "harvest_ids": sorted(ids)}}, ip,
    )


async def delete_drying_run(db: AsyncSession, actor: User, run_id: int, ip: str | None) -> ProductionBatchOut:
    batch_id = await db.scalar(
        select(ProductionBatchDryingRun.batch_id).where(ProductionBatchDryingRun.id == run_id)
    )
    if batch_id is None:
        raise NotFoundError("Không tìm thấy mẻ sấy")
    batch = await _get_batch(db, batch_id, lock=True)
    run = await db.scalar(select(ProductionBatchDryingRun).where(ProductionBatchDryingRun.id == run_id))
    if run is None:
        raise NotFoundError("Không tìm thấy mẻ sấy")

    before = {**_batch_snapshot(batch), "drying_run": _run_snapshot(run)}
    for harvest in await db.scalars(
        select(ProductionBatchHarvest).where(ProductionBatchHarvest.drying_run_id == run.id)
    ):
        harvest.drying_run_id = None
    await db.flush()
    await db.delete(run)
    await db.flush()
    await _refresh_dry_total(db, batch)
    return await _finish_yield_change(db, actor, batch, "delete_batch_drying", before, {}, ip)
