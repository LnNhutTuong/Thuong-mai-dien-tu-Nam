from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError, NotFoundError, UnprocessableError
from app.modules.audit.service import write_audit
from app.modules.inventory.models import InventoryLot, StockMovement
from app.modules.orders.models import (
    ORDER_STATUS_LABELS,
    ORDER_TYPE_LABELS,
    Order,
    OrderItem,
    OrderLotAllocation,
)
from app.modules.orders.schemas import (
    OrderActionIn,
    OrderIn,
    OrderItemOut,
    OrderLotAllocationOut,
    OrderOut,
    OrderProductOption,
)
from app.modules.products.models import Product
from app.modules.users.models import User


def _order_snapshot(order: Order, items: list[OrderItem]) -> dict:
    return {
        "id": order.id,
        "order_code": order.order_code,
        "order_type": order.order_type,
        "status": order.status,
        "customer_name": order.customer_name,
        "total_amount": str(order.total_amount),
        "items": [
            {"product_id": i.product_id, "quantity": str(i.quantity), "unit_price": str(i.unit_price)}
            for i in items
        ],
    }


async def _get_order(db: AsyncSession, order_id: int) -> Order:
    order = await db.get(Order, order_id)
    if not order:
        raise NotFoundError("Không tìm thấy đơn hàng")
    return order


async def _next_order_code(db: AsyncSession, today: date) -> str:
    prefix = f"ORD-{today:%Y%m%d}-"
    codes = (
        await db.scalars(select(Order.order_code).where(Order.order_code.like(f"{prefix}%")))
    ).all()
    max_seq = 0
    for code in codes:
        suffix = code[len(prefix):]
        if suffix.isdigit():
            max_seq = max(max_seq, int(suffix))
    return f"{prefix}{max_seq + 1:03d}"


async def _build_order_out(db: AsyncSession, order: Order) -> OrderOut:
    items = (
        await db.scalars(
            select(OrderItem).where(OrderItem.order_id == order.id).order_by(OrderItem.position)
        )
    ).all()
    allocs = (
        await db.scalars(
            select(OrderLotAllocation)
            .where(OrderLotAllocation.order_id == order.id)
            .order_by(OrderLotAllocation.id)
        )
    ).all()
    allocs_by_item: dict[int, list[OrderLotAllocationOut]] = {}
    for a in allocs:
        allocs_by_item.setdefault(a.order_item_id, []).append(
            OrderLotAllocationOut(
                id=a.id,
                lot_id=a.lot_id,
                lot_code=a.lot_code,
                quantity=a.quantity,
                status=a.status,
            )
        )

    return OrderOut(
        id=order.id,
        order_code=order.order_code,
        order_type=order.order_type,
        order_type_label=ORDER_TYPE_LABELS.get(order.order_type, order.order_type),
        status=order.status,
        status_label=ORDER_STATUS_LABELS.get(order.status, order.status),
        customer_name=order.customer_name,
        customer_phone=order.customer_phone,
        shipping_address=order.shipping_address,
        total_amount=order.total_amount,
        note=order.note,
        created_by_id=order.created_by_id,
        confirmed_by_id=order.confirmed_by_id,
        confirmed_at=order.confirmed_at,
        shipped_at=order.shipped_at,
        completed_at=order.completed_at,
        cancelled_at=order.cancelled_at,
        created_at=order.created_at,
        updated_at=order.updated_at,
        items=[
            OrderItemOut(
                id=it.id,
                product_id=it.product_id,
                sku=it.sku,
                product_name=it.product_name,
                unit=it.unit,
                quantity=it.quantity,
                unit_price=it.unit_price,
                line_total=it.line_total,
                position=it.position,
                allocations=allocs_by_item.get(it.id, []),
            )
            for it in items
        ],
    )


async def list_order_products(db: AsyncSession) -> list[OrderProductOption]:
    today = date.today()
    products = (
        await db.scalars(
            select(Product)
            .where(Product.is_active.is_(True), Product.product_type == "finished_good")
            .order_by(Product.sku)
        )
    ).all()
    if not products:
        return []

    pids = [p.id for p in products]
    avail_rows = (
        await db.execute(
            select(
                InventoryLot.product_id,
                func.coalesce(func.sum(InventoryLot.quantity_on_hand - InventoryLot.reserved_quantity), 0),
            )
            .where(
                InventoryLot.product_id.in_(pids),
                InventoryLot.quantity_on_hand > InventoryLot.reserved_quantity,
                or_(InventoryLot.expiry_date.is_(None), InventoryLot.expiry_date > today),
            )
            .group_by(InventoryLot.product_id)
        )
    ).all()
    avail_map = {pid: Decimal(str(qty)) for pid, qty in avail_rows}

    return [
        OrderProductOption(
            id=p.id,
            sku=p.sku,
            name=p.name,
            unit=p.unit,
            available_quantity=avail_map.get(p.id, Decimal("0")),
        )
        for p in products
    ]


async def list_orders(db: AsyncSession, status: str | None = None) -> list[OrderOut]:
    stmt = select(Order).order_by(Order.id.desc())
    if status:
        stmt = stmt.where(Order.status == status)
    orders = (await db.scalars(stmt)).all()
    return [await _build_order_out(db, o) for o in orders]


async def get_order(db: AsyncSession, order_id: int) -> OrderOut:
    order = await _get_order(db, order_id)
    return await _build_order_out(db, order)


async def create_order(
    db: AsyncSession, actor: User, body: OrderIn, ip: str | None
) -> OrderOut:
    pids = [item.product_id for item in body.items]
    products = (await db.scalars(select(Product).where(Product.id.in_(pids)))).all()
    by_id = {p.id: p for p in products}
    missing = [pid for pid in pids if pid not in by_id]
    if missing:
        raise UnprocessableError(f"Không tìm thấy hàng hóa ID: {', '.join(map(str, missing))}")
    inactive = [p.sku for p in products if not p.is_active]
    if inactive:
        raise UnprocessableError(f"Hàng hóa đã ngưng sử dụng: {', '.join(inactive)}")
    non_fg = [p.sku for p in products if p.product_type != "finished_good"]
    if non_fg:
        raise UnprocessableError(f"Đơn hàng chỉ nhận SKU thành phẩm: {', '.join(non_fg)}")

    order_code = await _next_order_code(db, date.today())
    total_amount = sum(
        ((it.quantity * it.unit_price).quantize(Decimal("0.01")) for it in body.items),
        Decimal("0.00"),
    )

    order = Order(
        order_code=order_code,
        order_type=body.order_type,
        status="pending",
        customer_name=body.customer_name.strip(),
        customer_phone=body.customer_phone.strip() if body.customer_phone else None,
        shipping_address=body.shipping_address.strip() if body.shipping_address else None,
        total_amount=total_amount,
        note=body.note.strip() if body.note else None,
        created_by_id=actor.id,
    )
    db.add(order)
    try:
        await db.flush()
        created_items: list[OrderItem] = []
        for pos, it in enumerate(body.items):
            p = by_id[it.product_id]
            line_total = (it.quantity * it.unit_price).quantize(Decimal("0.01"))
            oi = OrderItem(
                order_id=order.id,
                product_id=p.id,
                sku=p.sku,
                product_name=p.name,
                unit=p.unit,
                quantity=it.quantity,
                unit_price=it.unit_price,
                line_total=line_total,
                position=pos,
            )
            db.add(oi)
            created_items.append(oi)
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Không thể tạo đơn hàng do trùng mã đơn hoặc dữ liệu thay đổi")

    await write_audit(
        db,
        user_id=actor.id,
        action="create_order",
        entity="order",
        entity_id=str(order.id),
        after=_order_snapshot(order, created_items),
        ip=ip,
    )
    await db.commit()
    await db.refresh(order)
    return await _build_order_out(db, order)


async def confirm_order(
    db: AsyncSession, actor: User, order_id: int, body: OrderActionIn, ip: str | None
) -> OrderOut:
    order = await _get_order(db, order_id)
    if order.status != "pending":
        raise UnprocessableError("Chỉ có thể xác nhận đơn hàng đang ở trạng thái Mới tạo")

    items = (
        await db.scalars(
            select(OrderItem).where(OrderItem.order_id == order.id).order_by(OrderItem.position)
        )
    ).all()
    if not items:
        raise UnprocessableError("Đơn hàng chưa có sản phẩm")

    before = _order_snapshot(order, list(items))
    today = date.today()
    note = body.note.strip() if body.note else f"Giữ chỗ FEFO cho đơn {order.order_code}"

    for item in items:
        lots = (
            await db.scalars(
                select(InventoryLot)
                .where(
                    InventoryLot.product_id == item.product_id,
                    InventoryLot.quantity_on_hand > InventoryLot.reserved_quantity,
                    or_(InventoryLot.expiry_date.is_(None), InventoryLot.expiry_date > today),
                )
                .order_by(
                    InventoryLot.expiry_date.is_(None),
                    InventoryLot.expiry_date.asc(),
                    InventoryLot.received_date.asc(),
                    InventoryLot.id.asc(),
                )
                .with_for_update()
            )
        ).all()
        avail_total = sum((l.quantity_on_hand - l.reserved_quantity for l in lots), Decimal("0"))
        if avail_total < item.quantity:
            raise UnprocessableError(
                f"Không đủ tồn khả dụng còn hạn cho {item.sku} · {item.product_name}: "
                f"cần {item.quantity.normalize()} {item.unit}, hiện có {avail_total.normalize()} {item.unit}"
            )

        remaining = item.quantity
        for lot in lots:
            if remaining <= 0:
                break
            avail = lot.quantity_on_hand - lot.reserved_quantity
            if avail <= 0:
                continue
            take = min(avail, remaining)
            lot.reserved_quantity += take
            db.add(
                OrderLotAllocation(
                    order_id=order.id,
                    order_item_id=item.id,
                    lot_id=lot.id,
                    lot_code=lot.lot_code,
                    quantity=take,
                    status="reserved",
                )
            )
            db.add(
                StockMovement(
                    lot_id=lot.id,
                    movement_type="RESERVE",
                    quantity=take,
                    balance_after=lot.quantity_on_hand - lot.reserved_quantity,
                    reference_type="order",
                    reference_id=order.order_code,
                    note=note,
                    created_by_id=actor.id,
                )
            )
            remaining -= take

    order.status = "confirmed"
    order.confirmed_by_id = actor.id
    order.confirmed_at = datetime.now(timezone.utc)
    await db.flush()

    await write_audit(
        db,
        user_id=actor.id,
        action="confirm_order",
        entity="order",
        entity_id=str(order.id),
        before=before,
        after=_order_snapshot(order, list(items)),
        ip=ip,
    )
    await db.commit()
    await db.refresh(order)
    return await _build_order_out(db, order)


async def ship_order(
    db: AsyncSession, actor: User, order_id: int, body: OrderActionIn, ip: str | None
) -> OrderOut:
    order = await _get_order(db, order_id)
    if order.status != "confirmed":
        raise UnprocessableError("Chỉ có thể xuất giao đơn hàng đã xác nhận (đang giữ chỗ)")

    items = (
        await db.scalars(select(OrderItem).where(OrderItem.order_id == order.id))
    ).all()
    allocs = (
        await db.scalars(
            select(OrderLotAllocation)
            .where(OrderLotAllocation.order_id == order.id, OrderLotAllocation.status == "reserved")
            .order_by(OrderLotAllocation.id)
        )
    ).all()
    if not allocs:
        raise UnprocessableError("Đơn hàng chưa có phân bổ giữ chỗ kho")

    before = _order_snapshot(order, list(items))
    note = body.note.strip() if body.note else f"Xuất kho giao đơn {order.order_code}"
    lot_ids = list({a.lot_id for a in allocs})
    lots = (
        await db.scalars(select(InventoryLot).where(InventoryLot.id.in_(lot_ids)).with_for_update())
    ).all()
    lot_map = {l.id: l for l in lots}

    for alloc in allocs:
        lot = lot_map[alloc.lot_id]
        if lot.reserved_quantity < alloc.quantity or lot.quantity_on_hand < alloc.quantity:
            raise ConflictError(f"Lô {lot.lot_code} không đủ số lượng giữ chỗ để xuất")
        lot.reserved_quantity -= alloc.quantity
        lot.quantity_on_hand -= alloc.quantity
        alloc.status = "issued"
        db.add(
            StockMovement(
                lot_id=lot.id,
                movement_type="OUT",
                quantity=alloc.quantity,
                balance_after=lot.quantity_on_hand,
                reference_type="order",
                reference_id=order.order_code,
                note=note,
                created_by_id=actor.id,
            )
        )

    order.status = "shipping"
    order.shipped_at = datetime.now(timezone.utc)
    await db.flush()
    await write_audit(
        db,
        user_id=actor.id,
        action="ship_order",
        entity="order",
        entity_id=str(order.id),
        before=before,
        after=_order_snapshot(order, list(items)),
        ip=ip,
    )
    await db.commit()
    await db.refresh(order)
    return await _build_order_out(db, order)


async def complete_order(
    db: AsyncSession, actor: User, order_id: int, ip: str | None
) -> OrderOut:
    order = await _get_order(db, order_id)
    if order.status != "shipping":
        raise UnprocessableError("Chỉ có thể hoàn thành đơn hàng đang giao")

    items = (await db.scalars(select(OrderItem).where(OrderItem.order_id == order.id))).all()
    before = _order_snapshot(order, list(items))
    order.status = "completed"
    order.completed_at = datetime.now(timezone.utc)
    await db.flush()
    await write_audit(
        db,
        user_id=actor.id,
        action="complete_order",
        entity="order",
        entity_id=str(order.id),
        before=before,
        after=_order_snapshot(order, list(items)),
        ip=ip,
    )
    await db.commit()
    await db.refresh(order)
    return await _build_order_out(db, order)


async def cancel_order(
    db: AsyncSession, actor: User, order_id: int, body: OrderActionIn, ip: str | None
) -> OrderOut:
    order = await _get_order(db, order_id)
    if order.status not in ("pending", "confirmed"):
        raise UnprocessableError("Chỉ có thể hủy đơn hàng ở trạng thái Mới tạo hoặc Đã xác nhận")

    items = (await db.scalars(select(OrderItem).where(OrderItem.order_id == order.id))).all()
    before = _order_snapshot(order, list(items))
    note = body.note.strip() if body.note else f"Hủy giữ chỗ do hủy đơn {order.order_code}"

    if order.status == "confirmed":
        allocs = (
            await db.scalars(
                select(OrderLotAllocation)
                .where(OrderLotAllocation.order_id == order.id, OrderLotAllocation.status == "reserved")
                .order_by(OrderLotAllocation.id)
            )
        ).all()
        if allocs:
            lot_ids = list({a.lot_id for a in allocs})
            lots = (
                await db.scalars(select(InventoryLot).where(InventoryLot.id.in_(lot_ids)).with_for_update())
            ).all()
            lot_map = {l.id: l for l in lots}
            for alloc in allocs:
                lot = lot_map[alloc.lot_id]
                lot.reserved_quantity = max(Decimal("0"), lot.reserved_quantity - alloc.quantity)
                alloc.status = "released"
                db.add(
                    StockMovement(
                        lot_id=lot.id,
                        movement_type="RELEASE",
                        quantity=alloc.quantity,
                        balance_after=lot.quantity_on_hand - lot.reserved_quantity,
                        reference_type="order",
                        reference_id=order.order_code,
                        note=note,
                        created_by_id=actor.id,
                    )
                )

    order.status = "cancelled"
    order.cancelled_at = datetime.now(timezone.utc)
    await db.flush()
    await write_audit(
        db,
        user_id=actor.id,
        action="cancel_order",
        entity="order",
        entity_id=str(order.id),
        before=before,
        after=_order_snapshot(order, list(items)),
        ip=ip,
    )
    await db.commit()
    await db.refresh(order)
    return await _build_order_out(db, order)


async def delete_order(db: AsyncSession, actor: User, order_id: int, ip: str | None) -> None:
    order = await _get_order(db, order_id)
    if order.status != "pending":
        raise ConflictError("Chỉ có thể xóa đơn hàng đang ở trạng thái Mới tạo")

    items = (await db.scalars(select(OrderItem).where(OrderItem.order_id == order.id))).all()
    before = _order_snapshot(order, list(items))
    await db.delete(order)
    await db.flush()
    await write_audit(
        db,
        user_id=actor.id,
        action="delete_order",
        entity="order",
        entity_id=str(order_id),
        before=before,
        ip=ip,
    )
    await db.commit()
