from datetime import date, timedelta
from decimal import ROUND_CEILING, Decimal

from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import today_vn
from app.core.errors import ConflictError, NotFoundError, UnprocessableError
from app.core.locks import LOT_CODE, get_for_update, xact_lock
from app.modules.audit.service import write_audit
from app.modules.batches.models import ProductionBatch, ProductionBatchItem
from app.modules.batches.service import drying_blocker
from app.modules.cart.models import InventoryReservation
from app.modules.inventory.models import InventoryLot, LotCarton, StockMovement
from app.modules.inventory.schemas import (
    FefoAllocationOut,
    FefoOperationOut,
    InventoryBatchOption,
    InventoryBinOption,
    InventoryFormOptionsOut,
    InventoryLotOut,
    InventoryProductOption,
    InventoryWarehouseOption,
    IssueBatchBomIn,
    IssueFefoIn,
    LotPackagingOut,
    LowStockOut,
    NearExpiryOut,
    PackagingLineOut,
    LotReservationActionIn,
    ReceiveLotIn,
    StockAlertsOut,
    StockMovementOut,
    UpdateLotIn,
)
from app.modules.orders.models import OrderLotAllocation
from app.modules.products.models import PackagingBom, PackagingBomItem, Product
from app.modules.users.models import User
from app.modules.warehouses.models import Bin, Warehouse

EXPIRY_REQUIRED_TYPES = {"substrate_material", "finished_good"}
NEAR_EXPIRY_DAYS = 60   # FR-ERP-12: thành phẩm còn dưới 60 ngày


def _lot_snapshot(lot: InventoryLot) -> dict:
    return {
        "id": lot.id,
        "lot_code": lot.lot_code,
        "product_id": lot.product_id,
        "warehouse_id": lot.warehouse_id,
        "bin_id": lot.bin_id,
        "production_batch_id": lot.production_batch_id,
        "initial_quantity": str(lot.initial_quantity),
        "quantity_on_hand": str(lot.quantity_on_hand),
        "received_date": lot.received_date.isoformat(),
        "mfg_date": lot.mfg_date.isoformat() if lot.mfg_date else None,
        "expiry_date": lot.expiry_date.isoformat() if lot.expiry_date else None,
        "supplier_name": lot.supplier_name,
        "document_no": lot.document_no,
        "unit_cost": str(lot.unit_cost) if lot.unit_cost is not None else None,
    }


async def _lock_product(db: AsyncSession, product_id: int) -> Product:
    """Khóa hàng hóa để hai phiếu nhập cùng lúc không tính đè giá vốn lên nhau.

    FOR NO KEY UPDATE: không chặn việc thêm đơn hàng, giỏ hàng đang tham chiếu tới hàng hóa này.
    """
    return await db.scalar(
        select(Product)
        .where(Product.id == product_id)
        .with_for_update(key_share=True)
        .execution_options(populate_existing=True)
    )


async def _recompute_average_cost(db: AsyncSession, product: Product) -> None:
    """Bình quân gia quyền di động, tính lại từ sổ kho nên sửa/xóa phiếu nhập vẫn đúng.

    Chỉ phiếu mua có đơn giá làm đổi giá; hàng xuất, hàng trả về và thành phẩm tự sản xuất
    chỉ làm đổi số lượng đang tồn.
    """
    rows = await db.execute(
        select(
            StockMovement.movement_type,
            StockMovement.reference_type,
            StockMovement.quantity,
            InventoryLot.unit_cost,
        )
        .join(InventoryLot, InventoryLot.id == StockMovement.lot_id)
        .where(InventoryLot.product_id == product.id, StockMovement.movement_type.in_(("IN", "OUT")))
        .order_by(StockMovement.id)
    )
    on_hand = Decimal("0")
    average: Decimal | None = None
    for movement_type, reference_type, quantity, unit_cost in rows:
        if movement_type == "OUT":
            on_hand -= quantity
            continue
        if reference_type == "purchase_receipt" and unit_cost is not None:
            if average is None or on_hand <= 0:
                average = unit_cost
            else:
                average = (on_hand * average + quantity * unit_cost) / (on_hand + quantity)
        on_hand += quantity
    product.average_cost = average.quantize(Decimal("0.0001")) if average is not None else None


async def _next_auto_lot_code(db: AsyncSession, received_dt: date) -> str:
    await xact_lock(db, LOT_CODE)
    prefix = f"LOT-{received_dt:%Y%m%d}-"
    codes = (
        await db.scalars(
            select(InventoryLot.lot_code).where(InventoryLot.lot_code.like(f"{prefix}%"))
        )
    ).all()
    max_seq = 0
    for code in codes:
        suffix = code[len(prefix):]
        if suffix.isdigit():
            max_seq = max(max_seq, int(suffix))
    return f"{prefix}{max_seq + 1:03d}"


async def _next_batch_lot_code(db: AsyncSession, batch_code: str) -> str:
    await xact_lock(db, LOT_CODE)
    existing = set(
        (
            await db.scalars(
                select(InventoryLot.lot_code).where(
                    or_(
                        InventoryLot.lot_code == batch_code,
                        InventoryLot.lot_code.like(f"{batch_code}-%"),
                    )
                )
            )
        ).all()
    )
    if batch_code not in existing:
        return batch_code
    seq = 1
    while f"{batch_code}-{seq:02d}" in existing:
        seq += 1
    return f"{batch_code}-{seq:02d}"


def _to_lot_out(
    lot: InventoryLot,
    product: Product,
    wh: Warehouse,
    bin_obj: Bin | None,
    batch: ProductionBatch | None,
    show_cost: bool = True,
    packaging_issued: bool = False,
) -> InventoryLotOut:
    available = max(Decimal("0"), lot.quantity_on_hand - lot.reserved_quantity)
    return InventoryLotOut(
        id=lot.id,
        lot_code=lot.lot_code,
        product_id=lot.product_id,
        sku=product.sku,
        product_name=product.name,
        product_type=product.product_type,
        unit=product.unit,
        warehouse_id=lot.warehouse_id,
        warehouse_code=wh.code,
        warehouse_name=wh.name,
        warehouse_kind=wh.kind,
        bin_id=lot.bin_id,
        bin_code=bin_obj.code if bin_obj else None,
        production_batch_id=lot.production_batch_id,
        production_batch_code=batch.batch_code if batch else None,
        initial_quantity=lot.initial_quantity,
        quantity_on_hand=lot.quantity_on_hand,
        reserved_quantity=lot.reserved_quantity,
        available_quantity=available,
        received_date=lot.received_date,
        mfg_date=lot.mfg_date,
        expiry_date=lot.expiry_date,
        supplier_name=lot.supplier_name,
        note=lot.note,
        document_no=lot.document_no,
        unit_cost=lot.unit_cost if show_cost else None,
        average_cost=product.average_cost if show_cost else None,
        packaging_issued=packaging_issued,
        created_by_id=lot.created_by_id,
        created_at=lot.created_at,
    )


async def get_form_options(db: AsyncSession) -> InventoryFormOptionsOut:
    products = (
        await db.scalars(select(Product).where(Product.is_active.is_(True)).order_by(Product.sku))
    ).all()
    warehouses = (
        await db.scalars(select(Warehouse).where(Warehouse.is_active.is_(True)).order_by(Warehouse.code))
    ).all()
    bins = (
        await db.scalars(select(Bin).where(Bin.is_active.is_(True)).order_by(Bin.code))
    ).all()
    batches = (
        await db.scalars(
            select(ProductionBatch)
            .where(ProductionBatch.status == "say_lanh_dong_goi")
            .order_by(ProductionBatch.id.desc())
        )
    ).all()
    return InventoryFormOptionsOut(
        products=[
            InventoryProductOption(
                id=p.id, sku=p.sku, name=p.name, unit=p.unit, product_type=p.product_type
            )
            for p in products
        ],
        warehouses=[
            InventoryWarehouseOption(id=w.id, code=w.code, name=w.name, kind=w.kind)
            for w in warehouses
        ],
        bins=[
            InventoryBinOption(id=b.id, warehouse_id=b.warehouse_id, code=b.code)
            for b in bins
        ],
        batches=[
            InventoryBatchOption(
                id=b.id,
                batch_code=b.batch_code,
                formula_name=b.formula_name,
                actual_end_date=b.actual_end_date,
            )
            for b in batches
        ],
    )


async def list_lots(
    db: AsyncSession,
    warehouse_id: int | None = None,
    product_id: int | None = None,
    q: str | None = None,
    include_empty: bool = False,
    show_cost: bool = False,
) -> list[InventoryLotOut]:
    stmt = (
        select(InventoryLot, Product, Warehouse, Bin, ProductionBatch)
        .join(Product, Product.id == InventoryLot.product_id)
        .join(Warehouse, Warehouse.id == InventoryLot.warehouse_id)
        .outerjoin(Bin, Bin.id == InventoryLot.bin_id)
        .outerjoin(ProductionBatch, ProductionBatch.id == InventoryLot.production_batch_id)
    )
    if not include_empty:
        stmt = stmt.where(InventoryLot.quantity_on_hand > 0)
    if warehouse_id is not None:
        stmt = stmt.where(InventoryLot.warehouse_id == warehouse_id)
    if product_id is not None:
        stmt = stmt.where(InventoryLot.product_id == product_id)
    if q and q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                InventoryLot.lot_code.ilike(like),
                Product.sku.ilike(like),
                Product.name.ilike(like),
            )
        )
    stmt = stmt.order_by(
        InventoryLot.expiry_date.is_(None),
        InventoryLot.expiry_date.asc(),
        InventoryLot.received_date.asc(),
        InventoryLot.id.desc(),
    )
    rows = (await db.execute(stmt)).all()
    issued = await _lots_with_packaging(db, [lot.lot_code for lot, prod, *_ in rows if prod.product_type == "finished_good"])
    return [
        _to_lot_out(lot, prod, wh, b, batch, show_cost=show_cost, packaging_issued=lot.lot_code in issued)
        for lot, prod, wh, b, batch in rows
    ]


async def stock_alerts(db: AsyncSession) -> StockAlertsOut:
    """FR-ERP-12. Hàng ở kho lỗi/hủy không tính vào tồn dùng được và không nhắc cận date."""
    today = today_vn()
    usable = (
        select(
            InventoryLot.product_id,
            func.sum(InventoryLot.quantity_on_hand - InventoryLot.reserved_quantity).label("quantity"),
        )
        .join(Warehouse, Warehouse.id == InventoryLot.warehouse_id)
        .where(
            Warehouse.kind != "defective",
            InventoryLot.quantity_on_hand > InventoryLot.reserved_quantity,
            or_(InventoryLot.expiry_date.is_(None), InventoryLot.expiry_date > today),
        )
        .group_by(InventoryLot.product_id)
        .subquery()
    )
    available = func.coalesce(usable.c.quantity, 0)
    low_rows = await db.execute(
        select(Product, available)
        .outerjoin(usable, usable.c.product_id == Product.id)   # hàng chưa có lô nào vẫn phải nhắc
        .where(Product.is_active.is_(True), Product.min_stock.is_not(None), available < Product.min_stock)
        .order_by(Product.sku)
    )
    low_stock = [
        LowStockOut(
            product_id=p.id, sku=p.sku, product_name=p.name, product_type=p.product_type, unit=p.unit,
            available_quantity=Decimal(str(quantity)), min_stock=p.min_stock,
        )
        for p, quantity in low_rows
    ]
    near_rows = await db.execute(
        select(InventoryLot, Product, Warehouse.name, Bin.code)
        .join(Product, Product.id == InventoryLot.product_id)
        .join(Warehouse, Warehouse.id == InventoryLot.warehouse_id)
        .outerjoin(Bin, Bin.id == InventoryLot.bin_id)
        .where(
            Product.product_type == "finished_good",
            Warehouse.kind != "defective",
            InventoryLot.quantity_on_hand > 0,
            InventoryLot.expiry_date < today + timedelta(days=NEAR_EXPIRY_DAYS),
        )
        .order_by(InventoryLot.expiry_date, InventoryLot.lot_code)
    )
    near_expiry = [
        NearExpiryOut(
            lot_id=lot.id, lot_code=lot.lot_code, sku=p.sku, product_name=p.name, unit=p.unit,
            warehouse_name=warehouse_name, bin_code=bin_code, quantity_on_hand=lot.quantity_on_hand,
            reserved_quantity=lot.reserved_quantity, expiry_date=lot.expiry_date,
            days_left=(lot.expiry_date - today).days,
        )
        for lot, p, warehouse_name, bin_code in near_rows
    ]
    return StockAlertsOut(near_expiry_days=NEAR_EXPIRY_DAYS, low_stock=low_stock, near_expiry=near_expiry)


async def list_movements(db: AsyncSession, limit: int = 100) -> list[StockMovementOut]:
    stmt = (
        select(StockMovement, InventoryLot, Product, Warehouse, User.full_name)
        .join(InventoryLot, InventoryLot.id == StockMovement.lot_id)
        .join(Product, Product.id == InventoryLot.product_id)
        .join(Warehouse, Warehouse.id == InventoryLot.warehouse_id)
        .outerjoin(User, User.id == StockMovement.created_by_id)
        .order_by(StockMovement.id.desc())
        .limit(limit)
    )
    rows = (await db.execute(stmt)).all()
    return [
        StockMovementOut(
            id=mv.id,
            lot_id=lot.id,
            lot_code=lot.lot_code,
            product_id=prod.id,
            sku=prod.sku,
            product_name=prod.name,
            unit=prod.unit,
            warehouse_name=wh.name,
            movement_type=mv.movement_type,
            quantity=mv.quantity,
            balance_after=mv.balance_after,
            reference_type=mv.reference_type,
            reference_id=mv.reference_id,
            note=mv.note,
            created_by_id=mv.created_by_id,
            created_by_name=full_name or "Khách đặt online",
            created_at=mv.created_at,
        )
        for mv, lot, prod, wh, full_name in rows
    ]


async def receive_lot(
    db: AsyncSession, actor: User, body: ReceiveLotIn, ip: str | None
) -> InventoryLotOut:
    product = await db.get(Product, body.product_id)
    if not product or not product.is_active:
        raise UnprocessableError("Hàng hóa không tồn tại hoặc đã ngưng sử dụng")

    wh = await db.get(Warehouse, body.warehouse_id)
    if not wh or not wh.is_active:
        raise UnprocessableError("Kho đã chọn không tồn tại hoặc đã ngưng sử dụng")

    bin_obj: Bin | None = None
    if body.bin_id is not None:
        bin_obj = await db.get(Bin, body.bin_id)
        if not bin_obj or not bin_obj.is_active or bin_obj.warehouse_id != wh.id:
            raise UnprocessableError("Vị trí kệ không hợp lệ hoặc không thuộc kho đã chọn")

    batch: ProductionBatch | None = None
    if body.production_batch_id is not None:
        batch = await get_for_update(db, ProductionBatch, body.production_batch_id)
        if not batch:
            raise UnprocessableError("Không tìm thấy lô sản xuất")
        if batch.status != "say_lanh_dong_goi":
            raise UnprocessableError(
                "Chỉ được nhập kho thành phẩm từ Lô đã hoàn thành chặng Sấy lạnh & Đóng gói"
            )
        # lô cũ chưa có phiếu hái vẫn nhập được; đã ghi phiếu thì phải sấy đạt hết
        reason = await drying_blocker(db, batch.id, require_harvest=False)
        if reason:
            raise UnprocessableError(f"Chưa nhập kho được: {reason}")

    today = date.today()
    received_dt = body.received_date or today
    if received_dt > today:
        raise UnprocessableError("Ngày nhập kho không được lớn hơn ngày hôm nay")
    if body.mfg_date:
        if body.mfg_date > today:
            raise UnprocessableError("Ngày sản xuất không được lớn hơn ngày hôm nay")
        if body.mfg_date > received_dt:
            raise UnprocessableError("Ngày sản xuất không được lớn hơn ngày nhập kho")
    if product.product_type in EXPIRY_REQUIRED_TYPES and body.expiry_date is None:
        raise UnprocessableError(
            "Nguyên liệu và thành phẩm bắt buộc phải nhập Hạn sử dụng (HSD)"
        )
    if body.expiry_date:
        if body.mfg_date and body.expiry_date <= body.mfg_date:
            raise UnprocessableError("Hạn sử dụng phải sau ngày sản xuất")
        if body.expiry_date <= today:
            raise UnprocessableError("Không thể nhập hàng đã hết hạn hoặc hết hạn trong hôm nay")
        if body.expiry_date <= received_dt:
            raise UnprocessableError("Hạn sử dụng phải sau ngày nhập kho")

    if batch is not None and body.unit_cost is not None:
        raise UnprocessableError("Đơn giá nhập chỉ dùng cho phiếu mua từ nhà cung cấp")
    if body.unit_cost is not None:
        product = await _lock_product(db, product.id)

    raw_code = body.lot_code.strip() if body.lot_code else ""
    if raw_code:
        lot_code = raw_code
    elif batch is not None:
        lot_code = await _next_batch_lot_code(db, batch.batch_code)
    else:
        lot_code = await _next_auto_lot_code(db, received_dt)

    lot = InventoryLot(
        lot_code=lot_code,
        product_id=product.id,
        warehouse_id=wh.id,
        bin_id=bin_obj.id if bin_obj else None,
        production_batch_id=batch.id if batch else None,
        initial_quantity=body.quantity,
        quantity_on_hand=body.quantity,
        reserved_quantity=Decimal("0"),
        received_date=received_dt,
        mfg_date=body.mfg_date,
        expiry_date=body.expiry_date,
        supplier_name=body.supplier_name.strip() if body.supplier_name else None,
        note=body.note.strip() if body.note else None,
        document_no=(body.document_no or "").strip() or None,
        unit_cost=body.unit_cost,
        created_by_id=actor.id,
    )
    db.add(lot)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError(f"Mã lô kho đã tồn tại: {lot_code}")

    movement = StockMovement(
        lot_id=lot.id,
        movement_type="IN",
        quantity=body.quantity,
        balance_after=body.quantity,
        reference_type="production_output" if batch else "purchase_receipt",
        reference_id=batch.batch_code if batch else lot.lot_code,
        note=lot.note,
        created_by_id=actor.id,
    )
    db.add(movement)
    await db.flush()
    if lot.unit_cost is not None:
        await _recompute_average_cost(db, product)
        await db.flush()

    await write_audit(
        db,
        user_id=actor.id,
        action="receive_inventory_lot",
        entity="inventory_lot",
        entity_id=str(lot.id),
        after=_lot_snapshot(lot),
        ip=ip,
    )
    await db.commit()
    await db.refresh(lot)
    return _to_lot_out(lot, product, wh, bin_obj, batch)

async def _is_lot_untouched(db: AsyncSession, lot: InventoryLot) -> bool:
    if lot.reserved_quantity > 0 or lot.quantity_on_hand != lot.initial_quantity:
        return False
    other_mv = await db.scalar(
        select(StockMovement.id)
        .where(StockMovement.lot_id == lot.id, StockMovement.movement_type != "IN")
        .limit(1)
    )
    if other_mv is not None:
        return False
    return lot.lot_code not in await _lots_with_packaging(db, [lot.lot_code])


async def _has_cartons(db: AsyncSession, lot_id: int) -> bool:
    return await db.scalar(select(LotCarton.id).where(LotCarton.lot_id == lot_id).limit(1)) is not None


async def update_lot(
    db: AsyncSession, actor: User, lot_id: int, body: UpdateLotIn, ip: str | None
) -> InventoryLotOut:
    lot = await get_for_update(db, InventoryLot, lot_id)
    if not lot:
        raise NotFoundError("Không tìm thấy lô tồn kho")

    product = await db.get(Product, lot.product_id)
    if not product:
        raise NotFoundError("Không tìm thấy hàng hóa của lô")

    wh = await db.get(Warehouse, body.warehouse_id)
    if not wh or not wh.is_active:
        raise UnprocessableError("Kho đã chọn không tồn tại hoặc đã ngưng sử dụng")

    bin_obj: Bin | None = None
    if body.bin_id is not None:
        bin_obj = await db.get(Bin, body.bin_id)
        if not bin_obj or not bin_obj.is_active or bin_obj.warehouse_id != wh.id:
            raise UnprocessableError("Vị trí kệ không hợp lệ hoặc không thuộc kho đã chọn")

    today = date.today()
    if body.mfg_date:
        if body.mfg_date > today:
            raise UnprocessableError("Ngày sản xuất không được lớn hơn ngày hôm nay")
        if body.mfg_date > lot.received_date:
            raise UnprocessableError("Ngày sản xuất không được lớn hơn ngày nhập kho")
    if product.product_type in EXPIRY_REQUIRED_TYPES and body.expiry_date is None:
        raise UnprocessableError(
            "Nguyên liệu và thành phẩm bắt buộc phải nhập Hạn sử dụng (HSD)"
        )
    if body.expiry_date:
        if body.mfg_date and body.expiry_date <= body.mfg_date:
            raise UnprocessableError("Hạn sử dụng phải sau ngày sản xuất")
        if body.expiry_date <= today:
            raise UnprocessableError("Hạn sử dụng phải sau ngày hôm nay")
        if body.expiry_date <= lot.received_date:
            raise UnprocessableError("Hạn sử dụng phải sau ngày nhập kho")

    untouched = await _is_lot_untouched(db, lot)
    before = _lot_snapshot(lot)
    has_cartons = await _has_cartons(db, lot.id)

    if body.quantity is not None and body.quantity != lot.initial_quantity:
        if not untouched:
            raise ConflictError(
                "Lô đã phát sinh xuất kho, giữ chỗ hoặc đã xuất bao bì, không thể sửa số lượng nhập ban đầu"
            )
        if has_cartons:
            raise ConflictError("Lô đã có mã thùng, hãy xóa mã thùng trước khi sửa số lượng")
        lot.initial_quantity = body.quantity
        lot.quantity_on_hand = body.quantity
        in_mv = await db.scalar(
            select(StockMovement)
            .where(StockMovement.lot_id == lot.id, StockMovement.movement_type == "IN")
            .order_by(StockMovement.id.asc())
            .limit(1)
        )
        if in_mv:
            in_mv.quantity = body.quantity
            in_mv.balance_after = body.quantity

    sent = body.model_fields_set
    new_cost = body.unit_cost if "unit_cost" in sent else lot.unit_cost
    if new_cost is not None and lot.production_batch_id is not None:
        raise UnprocessableError("Đơn giá nhập chỉ dùng cho phiếu mua từ nhà cung cấp")
    quantity_changed = lot.initial_quantity != Decimal(before["initial_quantity"])
    cost_changed = new_cost != lot.unit_cost or (new_cost is not None and quantity_changed)
    if cost_changed:
        product = await _lock_product(db, product.id)
    lot.unit_cost = new_cost
    if "document_no" in sent:
        lot.document_no = (body.document_no or "").strip() or None

    if has_cartons and (body.mfg_date, body.expiry_date) != (lot.mfg_date, lot.expiry_date):
        if body.mfg_date is None:
            raise ConflictError("Lô đã có mã thùng, không bỏ trống được ngày sản xuất")
        lot.trace_synced_at = None   # Dự án 3 đang giữ ngày cũ, cần gửi lại

    lot.warehouse_id = wh.id
    lot.bin_id = bin_obj.id if bin_obj else None
    lot.mfg_date = body.mfg_date
    lot.expiry_date = body.expiry_date
    lot.supplier_name = body.supplier_name.strip() if body.supplier_name else None
    lot.note = body.note.strip() if body.note else None

    await db.flush()
    if cost_changed:
        await _recompute_average_cost(db, product)
        await db.flush()
    await write_audit(
        db,
        user_id=actor.id,
        action="update_inventory_lot",
        entity="inventory_lot",
        entity_id=str(lot.id),
        before=before,
        after=_lot_snapshot(lot),
        ip=ip,
    )
    await db.commit()
    await db.refresh(lot)
    batch = await db.get(ProductionBatch, lot.production_batch_id) if lot.production_batch_id else None
    return _to_lot_out(lot, product, wh, bin_obj, batch)


async def delete_lot(db: AsyncSession, actor: User, lot_id: int, ip: str | None) -> None:
    lot = await get_for_update(db, InventoryLot, lot_id)
    if not lot:
        raise NotFoundError("Không tìm thấy lô tồn kho")

    if not await _is_lot_untouched(db, lot):
        raise ConflictError(
            "Không thể xóa lô đã phát sinh xuất kho, đang giữ chỗ hoặc đã xuất bao bì"
        )
    if await _has_cartons(db, lot.id):
        raise ConflictError("Lô đã có mã thùng, hãy xóa mã thùng trước khi xóa phiếu nhập")

    before = _lot_snapshot(lot)
    priced_product = await _lock_product(db, lot.product_id) if lot.unit_cost is not None else None
    try:
        await db.execute(delete(StockMovement).where(StockMovement.lot_id == lot.id))
        await db.delete(lot)
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Không thể xóa lô đã có đơn hàng hoặc giỏ hàng tham chiếu")
    if priced_product is not None:
        await _recompute_average_cost(db, priced_product)
        await db.flush()
    await write_audit(
        db,
        user_id=actor.id,
        action="delete_inventory_lot",
        entity="inventory_lot",
        entity_id=str(lot_id),
        before=before,
        ip=ip,
    )
    await db.commit()



def not_in_defective_warehouse():
    """Điều kiện: lô không nằm trong kho lỗi/hủy.

    Dùng subquery thay vì join để FOR UPDATE chỉ khóa dòng lô, không khóa dòng kho.
    """
    return InventoryLot.warehouse_id.not_in(select(Warehouse.id).where(Warehouse.kind == "defective"))


async def lock_product_lots(db: AsyncSession, product_ids: list[int]) -> None:
    """Khóa các lô còn hàng của những SKU này theo id tăng dần.

    Xác nhận đơn, xuất/giữ FEFO và xuất BOM đều khóa theo thứ tự này nên không chờ vòng tròn
    (deadlock) với nhau; sau đó mới sắp theo FEFO.
    """
    await db.execute(
        select(InventoryLot.id)
        .where(InventoryLot.product_id.in_(product_ids), InventoryLot.quantity_on_hand > 0)
        .order_by(InventoryLot.id.asc())
        .with_for_update()
    )


async def _quantity_held_for_orders_and_carts(db: AsyncSession, lot_id: int) -> Decimal:
    """Phần reserved_quantity thuộc đơn hàng/giỏ hàng, không được hủy hay xuất tay."""
    for_orders = await db.scalar(
        select(func.coalesce(func.sum(OrderLotAllocation.quantity), 0)).where(
            OrderLotAllocation.lot_id == lot_id, OrderLotAllocation.status == "reserved"
        )
    )
    for_carts = await db.scalar(
        select(func.coalesce(func.sum(InventoryReservation.quantity), 0)).where(
            InventoryReservation.lot_id == lot_id, InventoryReservation.status == "active"
        )
    )
    return Decimal(str(for_orders)) + Decimal(str(for_carts))


async def _require_manual_reservation(db: AsyncSession, lot: InventoryLot, quantity: Decimal) -> None:
    held = await _quantity_held_for_orders_and_carts(db, lot.id)
    manual = max(Decimal("0"), lot.reserved_quantity - held)
    if quantity > manual:
        raise UnprocessableError(
            f"Lô {lot.lot_code} đang giữ {held.normalize():f} cho đơn hàng/giỏ hàng; "
            f"chỉ được hủy hoặc xuất tối đa {manual.normalize():f} đã giữ chỗ thủ công"
        )


async def _eligible_fefo_lots(
    db: AsyncSession,
    product_id: int,
    warehouse_id: int | None,
    allow_defective: bool,
) -> list[InventoryLot]:
    await lock_product_lots(db, [product_id])
    today = date.today()
    stmt = select(InventoryLot).where(
        InventoryLot.product_id == product_id,
        InventoryLot.quantity_on_hand > InventoryLot.reserved_quantity,
        or_(InventoryLot.expiry_date.is_(None), InventoryLot.expiry_date > today),
    )
    if warehouse_id is not None:
        stmt = stmt.where(InventoryLot.warehouse_id == warehouse_id)
    if not allow_defective:
        stmt = stmt.where(not_in_defective_warehouse())
    stmt = stmt.order_by(
        InventoryLot.expiry_date.is_(None),
        InventoryLot.expiry_date.asc(),
        InventoryLot.received_date.asc(),
        InventoryLot.id.asc(),
    ).with_for_update().execution_options(populate_existing=True)
    return list((await db.scalars(stmt)).all())


async def _allocate_fefo(
    db: AsyncSession,
    actor: User,
    *,
    product: Product,
    quantity: Decimal,
    warehouse_id: int | None,
    mode: str,
    reference_type: str,
    reference_id: str | None,
    note: str | None,
    allow_defective: bool = False,
) -> list[FefoAllocationOut]:
    lots = await _eligible_fefo_lots(db, product.id, warehouse_id, allow_defective)
    total_available = sum(
        (lot.quantity_on_hand - lot.reserved_quantity for lot in lots),
        Decimal("0"),
    )
    if total_available < quantity:
        raise UnprocessableError(
            f"Không đủ tồn khả dụng còn hạn cho {product.sku} · {product.name}: "
            f"cần {quantity.normalize()} {product.unit}, hiện có {total_available.normalize()} {product.unit}"
        )

    wh_ids = {lot.warehouse_id for lot in lots}
    bin_ids = {lot.bin_id for lot in lots if lot.bin_id is not None}
    wh_map = (
        {w.id: w for w in (await db.scalars(select(Warehouse).where(Warehouse.id.in_(wh_ids)))).all()}
        if wh_ids
        else {}
    )
    bin_map = (
        {b.id: b for b in (await db.scalars(select(Bin).where(Bin.id.in_(bin_ids)))).all()}
        if bin_ids
        else {}
    )

    remaining = quantity
    allocations: list[FefoAllocationOut] = []
    for lot in lots:
        if remaining <= 0:
            break
        wh = wh_map[lot.warehouse_id]
        bin_obj = bin_map.get(lot.bin_id) if lot.bin_id else None
        avail = lot.quantity_on_hand - lot.reserved_quantity
        if avail <= 0:
            continue
        take = min(avail, remaining)
        if mode == "OUT":
            lot.quantity_on_hand -= take
            balance_after = lot.quantity_on_hand
        else:
            lot.reserved_quantity += take
            balance_after = lot.quantity_on_hand - lot.reserved_quantity

        db.add(
            StockMovement(
                lot_id=lot.id,
                movement_type=mode,
                quantity=take,
                balance_after=balance_after,
                reference_type=reference_type,
                reference_id=reference_id,
                note=note,
                created_by_id=actor.id,
            )
        )
        allocations.append(
            FefoAllocationOut(
                lot_id=lot.id,
                lot_code=lot.lot_code,
                warehouse_name=wh.name,
                bin_code=bin_obj.code if bin_obj else None,
                quantity=take,
                expiry_date=lot.expiry_date,
                balance_after=balance_after,
            )
        )
        remaining -= take

    return allocations


async def issue_fefo(
    db: AsyncSession, actor: User, body: IssueFefoIn, ip: str | None
) -> FefoOperationOut:
    product = await db.get(Product, body.product_id)
    if not product:
        raise NotFoundError("Không tìm thấy hàng hóa")
    if body.warehouse_id is not None:
        wh = await db.get(Warehouse, body.warehouse_id)
        if not wh:
            raise NotFoundError("Không tìm thấy kho đã chọn")

    note = body.note.strip() if body.note else None
    allocations = await _allocate_fefo(
        db,
        actor,
        product=product,
        quantity=body.quantity,
        warehouse_id=body.warehouse_id,
        mode="OUT",
        reference_type=body.reference_type or "manual_issue",
        reference_id=body.reference_id,
        note=note,
        # chọn đích danh kho lỗi/hủy là cách xuất hủy hàng; không chọn kho thì bỏ qua kho đó
        allow_defective=body.warehouse_id is not None,
    )
    await db.flush()
    await write_audit(
        db,
        user_id=actor.id,
        action="issue_inventory_fefo",
        entity="product",
        entity_id=str(product.id),
        after={
            "product_id": product.id,
            "sku": product.sku,
            "quantity": str(body.quantity),
            "allocations": [
                {"lot_id": a.lot_id, "lot_code": a.lot_code, "quantity": str(a.quantity)}
                for a in allocations
            ],
        },
        ip=ip,
    )
    await db.commit()
    return FefoOperationOut(total_quantity=body.quantity, allocations=allocations)


async def reserve_fefo(
    db: AsyncSession, actor: User, body: IssueFefoIn, ip: str | None
) -> FefoOperationOut:
    product = await db.get(Product, body.product_id)
    if not product:
        raise NotFoundError("Không tìm thấy hàng hóa")
    if body.warehouse_id is not None:
        wh = await db.get(Warehouse, body.warehouse_id)
        if not wh:
            raise NotFoundError("Không tìm thấy kho đã chọn")

    note = body.note.strip() if body.note else None
    allocations = await _allocate_fefo(
        db,
        actor,
        product=product,
        quantity=body.quantity,
        warehouse_id=body.warehouse_id,
        mode="RESERVE",
        reference_type=body.reference_type or "manual_reserve",
        reference_id=body.reference_id,
        note=note,
    )
    await db.flush()
    await write_audit(
        db,
        user_id=actor.id,
        action="reserve_inventory_fefo",
        entity="product",
        entity_id=str(product.id),
        after={
            "product_id": product.id,
            "sku": product.sku,
            "quantity": str(body.quantity),
            "allocations": [
                {"lot_id": a.lot_id, "lot_code": a.lot_code, "quantity": str(a.quantity)}
                for a in allocations
            ],
        },
        ip=ip,
    )
    await db.commit()
    return FefoOperationOut(total_quantity=body.quantity, allocations=allocations)


async def release_reservation(
    db: AsyncSession, actor: User, lot_id: int, body: LotReservationActionIn, ip: str | None
) -> InventoryLotOut:
    lot = await get_for_update(db, InventoryLot, lot_id)
    if not lot:
        raise NotFoundError("Không tìm thấy lô tồn kho")
    if body.quantity > lot.reserved_quantity:
        raise UnprocessableError(
            f"Số lượng hủy giữ chỗ vượt quá lượng đang giữ ({lot.reserved_quantity.normalize():f})"
        )
    await _require_manual_reservation(db, lot, body.quantity)

    before = _lot_snapshot(lot)
    lot.reserved_quantity -= body.quantity
    avail_after = lot.quantity_on_hand - lot.reserved_quantity

    db.add(
        StockMovement(
            lot_id=lot.id,
            movement_type="RELEASE",
            quantity=body.quantity,
            balance_after=avail_after,
            reference_type=body.reference_type or "manual_release",
            reference_id=body.reference_id or lot.lot_code,
            note=body.note.strip() if body.note else None,
            created_by_id=actor.id,
        )
    )
    await db.flush()
    await write_audit(
        db,
        user_id=actor.id,
        action="release_inventory_reservation",
        entity="inventory_lot",
        entity_id=str(lot.id),
        before=before,
        after=_lot_snapshot(lot),
        ip=ip,
    )
    await db.commit()
    await db.refresh(lot)
    product = await db.get(Product, lot.product_id)
    wh = await db.get(Warehouse, lot.warehouse_id)
    bin_obj = await db.get(Bin, lot.bin_id) if lot.bin_id else None
    batch = await db.get(ProductionBatch, lot.production_batch_id) if lot.production_batch_id else None
    assert product and wh
    return _to_lot_out(lot, product, wh, bin_obj, batch)


async def consume_reserved(
    db: AsyncSession, actor: User, lot_id: int, body: LotReservationActionIn, ip: str | None
) -> InventoryLotOut:
    lot = await get_for_update(db, InventoryLot, lot_id)
    if not lot:
        raise NotFoundError("Không tìm thấy lô tồn kho")
    if body.quantity > lot.reserved_quantity:
        raise UnprocessableError(
            f"Số lượng xuất vượt quá lượng đang giữ chỗ ({lot.reserved_quantity.normalize()})"
        )
    if body.quantity > lot.quantity_on_hand:
        raise UnprocessableError("Số lượng xuất vượt quá tồn thực tế của lô")
    await _require_manual_reservation(db, lot, body.quantity)

    before = _lot_snapshot(lot)
    lot.reserved_quantity -= body.quantity
    lot.quantity_on_hand -= body.quantity

    db.add(
        StockMovement(
            lot_id=lot.id,
            movement_type="OUT",
            quantity=body.quantity,
            balance_after=lot.quantity_on_hand,
            reference_type=body.reference_type or "reserved_issue",
            reference_id=body.reference_id or lot.lot_code,
            note=body.note.strip() if body.note else None,
            created_by_id=actor.id,
        )
    )
    await db.flush()
    await write_audit(
        db,
        user_id=actor.id,
        action="consume_reserved_inventory",
        entity="inventory_lot",
        entity_id=str(lot.id),
        before=before,
        after=_lot_snapshot(lot),
        ip=ip,
    )
    await db.commit()
    await db.refresh(lot)
    product = await db.get(Product, lot.product_id)
    wh = await db.get(Warehouse, lot.warehouse_id)
    bin_obj = await db.get(Bin, lot.bin_id) if lot.bin_id else None
    batch = await db.get(ProductionBatch, lot.production_batch_id) if lot.production_batch_id else None
    assert product and wh
    return _to_lot_out(lot, product, wh, bin_obj, batch)


async def issue_batch_bom(
    db: AsyncSession, actor: User, batch_id: int, body: IssueBatchBomIn, ip: str | None
) -> FefoOperationOut:
    # Khóa lô sản xuất trước khi kiểm tra "đã xuất chưa" để 2 lần bấm không xuất 2 lần
    batch = await get_for_update(db, ProductionBatch, batch_id)
    if not batch:
        raise NotFoundError("Không tìm thấy lô sản xuất")

    already = await db.scalar(
        select(StockMovement.id)
        .where(
            StockMovement.reference_type == "production_batch",
            StockMovement.reference_id == batch.batch_code,
            StockMovement.movement_type == "OUT",
        )
        .limit(1)
    )
    if already is not None:
        raise ConflictError(f"Lô {batch.batch_code} đã xuất kho nguyên liệu BOM rồi")

    items = (
        await db.scalars(
            select(ProductionBatchItem)
            .where(ProductionBatchItem.batch_id == batch.id)
            .order_by(ProductionBatchItem.position)
        )
    ).all()
    if not items:
        raise UnprocessableError("Lô sản xuất chưa có định mức nguyên liệu BOM")

    all_allocations: list[FefoAllocationOut] = []
    total_qty = Decimal("0")
    note = body.note.strip() if body.note else f"Xuất nguyên liệu BOM cho lô {batch.batch_code}"
    await lock_product_lots(db, [item.product_id for item in items])

    for item in items:
        product = await db.get(Product, item.product_id)
        if not product:
            raise NotFoundError(f"Không tìm thấy hàng hóa ID {item.product_id}")
        allocs = await _allocate_fefo(
            db,
            actor,
            product=product,
            quantity=item.required_quantity,
            warehouse_id=body.warehouse_id,
            mode="OUT",
            reference_type="production_batch",
            reference_id=batch.batch_code,
            note=note,
        )
        all_allocations.extend(allocs)
        total_qty += item.required_quantity

    await db.flush()
    await write_audit(
        db,
        user_id=actor.id,
        action="issue_batch_bom_fefo",
        entity="production_batch",
        entity_id=str(batch.id),
        after={
            "batch_code": batch.batch_code,
            "allocations": [
                {"lot_id": a.lot_id, "lot_code": a.lot_code, "quantity": str(a.quantity)}
                for a in all_allocations
            ],
        },
        ip=ip,
    )
    await db.commit()
    return FefoOperationOut(total_quantity=total_qty, allocations=all_allocations)


# ---------------- Bao bì đóng gói theo BOM (FR-ERP-02) ----------------
PACKAGING_OUT = "packaging_bom"
PACKAGING_BACK = "packaging_return"


async def _lots_with_packaging(db: AsyncSession, lot_codes: list[str]) -> set[str]:
    """Mã lô thành phẩm đang xuất bao bì: lần xuất mới nhất chưa được hoàn lại."""
    if not lot_codes:
        return set()
    rows = await db.execute(
        select(StockMovement.reference_id, StockMovement.reference_type, func.max(StockMovement.id))
        .where(
            StockMovement.reference_type.in_((PACKAGING_OUT, PACKAGING_BACK)),
            StockMovement.reference_id.in_(lot_codes),
        )
        .group_by(StockMovement.reference_id, StockMovement.reference_type)
    )
    last: dict[str, dict[str, int]] = {}
    for code, kind, movement_id in rows:
        last.setdefault(code, {})[kind] = movement_id
    return {code for code, ids in last.items() if ids.get(PACKAGING_OUT, 0) > ids.get(PACKAGING_BACK, 0)}


async def _issued_movements(db: AsyncSession, lot_code: str) -> list[StockMovement]:
    """Các dòng trừ bao bì của lần xuất chưa hoàn."""
    returned_at = await db.scalar(
        select(func.coalesce(func.max(StockMovement.id), 0)).where(
            StockMovement.reference_type == PACKAGING_BACK, StockMovement.reference_id == lot_code
        )
    )
    return list(
        await db.scalars(
            select(StockMovement)
            .where(
                StockMovement.reference_type == PACKAGING_OUT,
                StockMovement.reference_id == lot_code,
                StockMovement.id > returned_at,
            )
            .order_by(StockMovement.lot_id, StockMovement.id)
        )
    )


async def _required_packaging(db: AsyncSession, lot: InventoryLot) -> list[tuple[Product, Decimal]] | None:
    bom = await db.scalar(select(PackagingBom).where(PackagingBom.product_id == lot.product_id))
    if not bom:
        return None
    rows = await db.execute(
        select(PackagingBomItem, Product)
        .join(Product, Product.id == PackagingBomItem.product_id)
        .where(PackagingBomItem.bom_id == bom.id)
        .order_by(PackagingBomItem.position)
    )
    # bao bì không chia lẻ được: 30 hộp với định mức 1 thùng / 20 hộp thì cần 2 thùng
    return [
        (product, (item.quantity * lot.initial_quantity / bom.base_quantity).to_integral_value(rounding=ROUND_CEILING))
        for item, product in rows
    ]


async def _finished_lot(db: AsyncSession, lot_id: int, *, lock: bool) -> InventoryLot:
    lot = await (get_for_update(db, InventoryLot, lot_id) if lock else db.get(InventoryLot, lot_id))
    if not lot:
        raise NotFoundError("Không tìm thấy lô tồn kho")
    product = await db.get(Product, lot.product_id)
    if not product or product.product_type != "finished_good":
        raise UnprocessableError("Chỉ lô thành phẩm mới xuất bao bì đóng gói")
    return lot


async def get_lot_packaging(db: AsyncSession, lot_id: int) -> LotPackagingOut:
    lot = await _finished_lot(db, lot_id, lock=False)
    issued = await _issued_movements(db, lot.lot_code)
    if issued:
        totals: dict[int, Decimal] = {}
        rows = await db.execute(
            select(InventoryLot.product_id, StockMovement.quantity)
            .join(InventoryLot, InventoryLot.id == StockMovement.lot_id)
            .where(StockMovement.id.in_([m.id for m in issued]))
        )
        for product_id, quantity in rows:
            totals[product_id] = totals.get(product_id, Decimal("0")) + quantity
        products = await db.scalars(select(Product).where(Product.id.in_(totals)).order_by(Product.sku))
        return LotPackagingOut(issued=True, has_bom=True, items=[
            PackagingLineOut(sku=p.sku, product_name=p.name, unit=p.unit, quantity=totals[p.id]) for p in products
        ])
    required = await _required_packaging(db, lot)
    items = []
    for product, quantity in required or []:
        # chỉ xem trước nên không khóa lô; điều kiện giống _eligible_fefo_lots
        available = Decimal(str(await db.scalar(
            select(func.coalesce(func.sum(InventoryLot.quantity_on_hand - InventoryLot.reserved_quantity), 0)).where(
                InventoryLot.product_id == product.id,
                InventoryLot.quantity_on_hand > InventoryLot.reserved_quantity,
                or_(InventoryLot.expiry_date.is_(None), InventoryLot.expiry_date > date.today()),
                not_in_defective_warehouse(),
            )
        )))
        items.append(PackagingLineOut(
            sku=product.sku, product_name=product.name, unit=product.unit, quantity=quantity, available=available))
    return LotPackagingOut(issued=False, has_bom=required is not None, items=items)


async def issue_lot_packaging(
    db: AsyncSession, actor: User, lot_id: int, ip: str | None
) -> LotPackagingOut:
    # khóa lô thành phẩm để hai lần bấm không trừ bao bì hai lần
    lot = await _finished_lot(db, lot_id, lock=True)
    if await _issued_movements(db, lot.lot_code):
        raise ConflictError(f"Lô {lot.lot_code} đã xuất bao bì rồi")
    required = await _required_packaging(db, lot)
    if required is None:
        raise UnprocessableError("Thành phẩm này chưa khai BOM đóng gói")

    await lock_product_lots(db, [product.id for product, _ in required])
    allocations: list[FefoAllocationOut] = []
    for product, quantity in required:
        allocations.extend(await _allocate_fefo(
            db, actor, product=product, quantity=quantity, warehouse_id=None, mode="OUT",
            reference_type=PACKAGING_OUT, reference_id=lot.lot_code,
            note=f"Xuất bao bì đóng gói cho lô {lot.lot_code}",
        ))
    await db.flush()
    await write_audit(
        db, user_id=actor.id, action="issue_lot_packaging", entity="inventory_lot", entity_id=str(lot.id),
        after={"lot_code": lot.lot_code,
               "allocations": [{"lot_code": a.lot_code, "quantity": str(a.quantity)} for a in allocations]},
        ip=ip,
    )
    await db.commit()
    return await get_lot_packaging(db, lot_id)


async def return_lot_packaging(
    db: AsyncSession, actor: User, lot_id: int, ip: str | None
) -> LotPackagingOut:
    """Hoàn bao bì xuất nhầm: cộng lại đúng lô đã trừ, sổ kho giữ cả hai chiều."""
    lot = await _finished_lot(db, lot_id, lock=True)
    issued = await _issued_movements(db, lot.lot_code)
    if not issued:
        raise ConflictError(f"Lô {lot.lot_code} chưa xuất bao bì")
    returned = []
    for movement in issued:     # đã sắp theo lot_id nên khóa cùng thứ tự với các luồng xuất kho
        source = await get_for_update(db, InventoryLot, movement.lot_id)
        source.quantity_on_hand += movement.quantity
        db.add(StockMovement(
            lot_id=source.id, movement_type="IN", quantity=movement.quantity,
            balance_after=source.quantity_on_hand, reference_type=PACKAGING_BACK, reference_id=lot.lot_code,
            note=f"Hoàn bao bì của lô {lot.lot_code}", created_by_id=actor.id,
        ))
        returned.append({"lot_code": source.lot_code, "quantity": str(movement.quantity)})
    await db.flush()
    await write_audit(
        db, user_id=actor.id, action="return_lot_packaging", entity="inventory_lot", entity_id=str(lot.id),
        after={"lot_code": lot.lot_code, "returned": returned}, ip=ip,
    )
    await db.commit()
    return await get_lot_packaging(db, lot_id)
