from datetime import UTC, date, datetime, timedelta, timezone
from decimal import Decimal
import re
import uuid

import jwt
from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.locks import ORDER_CODE, get_for_update, xact_lock
from app.core.errors import ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, UnprocessableError
from app.core.security import decode_token
from app.modules.audit.service import write_audit
from app.modules.batches.models import ProductionBatch
from app.modules.cart import service as cart_service
from app.modules.cart.models import CartItem, InventoryReservation
from app.modules.cart.service import CartOwner
from app.modules.customers.loyalty import award_order_completed_points_in_tx, normalize_vn_phone
from app.modules.customers.otp_store import otp_store
from app.modules.ecom_catalog.models import EcomProduct, ProductVariant
from app.modules.inventory.models import InventoryLot, StockMovement
from app.modules.inventory.service import lock_product_lots, not_in_defective_warehouse
from app.modules.orders.models import (
    ORDER_STATUS_LABELS,
    ORDER_TYPE_LABELS,
    PAYMENT_METHOD_LABELS,
    PAYMENT_STATUS_LABELS,
    SHIPPING_STATUS_LABELS,
    Order,
    OrderItem,
    OrderLotAllocation,
)
from app.modules.orders.issue_note import require_issue_note
from app.modules.orders.ship_scan import require_ship_scan
from app.modules.orders.schemas import (
    EcomOrderCreateIn,
    EcomTrackOrdersOut,
    EcomTrackOtpRequestOut,
    OrderActionIn,
    OrderIn,
    OrderItemOut,
    OrderLotAllocationOut,
    OrderMergeIn,
    OrderOut,
    OrderPaymentSummaryOut,
    OrderProductOption,
    OrderRecipientIn,
    OrderReturnIn,
    PickListLineOut,
    PickListOrderOut,
    PickListOut,
    PickListShareOut,
)
from app.modules.payments.models import PaymentTransaction
from app.modules.payments.providers import build_provider_initiation
from app.modules.products.models import Product
from app.modules.users.models import User
from app.modules.warehouses.models import Bin, Warehouse


def _order_snapshot(order: Order, items: list[OrderItem]) -> dict:
    return {
        "id": order.id,
        "order_code": order.order_code,
        "order_type": order.order_type,
        "channel": order.channel,
        "source": order.source,
        "status": order.status,
        "payment_method": order.payment_method,
        "payment_status": order.payment_status,
        "customer_name": order.customer_name,
        "total_amount": str(order.total_amount),
        "items": [
            {
                "product_id": i.product_id,
                "variant_id": i.variant_id,
                "batch_id": i.batch_id,
                "quantity": str(i.quantity),
                "unit_price": str(i.unit_price),
            }
            for i in items
        ],
    }


def _owner_cart_filter(model, owner: CartOwner):
    if owner.customer_id is not None:
        return model.customer_id == owner.customer_id
    return (model.session_id == owner.session_id) & (model.customer_id.is_(None))


def _is_returned(order: Order) -> bool:
    # Chỉ hoàn hàng mới hủy được đơn đã xuất kho, nên không cần thêm trạng thái riêng
    return order.status == "cancelled" and order.shipped_at is not None


def _add_note(current: str | None, extra: str) -> str:
    """Nối ghi chú, phần mới đứng trước để không bị cắt mất khi vượt 1000 ký tự."""
    return (f"{extra} | {current}" if current else extra)[:1000]


async def _get_order(db: AsyncSession, order_id: int, *, lock: bool = False) -> Order:
    """lock=True cho mọi thao tác đổi trạng thái: hai yêu cầu cùng lúc phải xếp hàng."""
    order = await (get_for_update(db, Order, order_id) if lock else db.get(Order, order_id))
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


def _payment_summary_out(tx: PaymentTransaction | None) -> OrderPaymentSummaryOut | None:
    if tx is None:
        return None
    is_vietqr = tx.provider == "vietqr"
    return OrderPaymentSummaryOut(
        id=tx.id,
        transaction_code=tx.transaction_code,
        provider=tx.provider,
        status=tx.status,
        amount=tx.amount,
        currency=tx.currency,
        transfer_content=tx.transfer_content,
        qr_payload=tx.qr_payload,
        qr_image_url=tx.qr_image_url,
        payment_url=tx.payment_url,
        bank_code=settings.vietqr_bank_code if is_vietqr else None,
        account_no=settings.vietqr_account_no if is_vietqr else None,
        account_name=settings.vietqr_account_name if is_vietqr else None,
        paid_at=tx.paid_at,
    )


_IN_CHUNK = 1000  # giới hạn số tham số mỗi câu IN (asyncpg tối đa 32767)


async def _build_order_out(db: AsyncSession, order: Order) -> OrderOut:
    return (await _build_orders_out(db, [order]))[0]


async def _build_orders_out(db: AsyncSession, orders: list[Order]) -> list[OrderOut]:
    """Nạp dòng hàng, phân bổ lô, giao dịch mới nhất cho cả danh sách (3 truy vấn mỗi 1000 đơn)."""
    items: dict[int, list[OrderItem]] = {}
    allocs: dict[int, list[OrderLotAllocation]] = {}
    latest_tx: dict[int, PaymentTransaction] = {}
    ids = [o.id for o in orders]
    for start in range(0, len(ids), _IN_CHUNK):
        chunk = ids[start:start + _IN_CHUNK]
        for row in await db.scalars(
            select(OrderItem).where(OrderItem.order_id.in_(chunk)).order_by(OrderItem.position)
        ):
            items.setdefault(row.order_id, []).append(row)
        for row in await db.scalars(
            select(OrderLotAllocation)
            .where(OrderLotAllocation.order_id.in_(chunk))
            .order_by(OrderLotAllocation.id)
        ):
            allocs.setdefault(row.order_id, []).append(row)
        newest = (
            select(func.max(PaymentTransaction.id))
            .where(PaymentTransaction.order_id.in_(chunk))
            .group_by(PaymentTransaction.order_id)
        )
        for row in await db.scalars(select(PaymentTransaction).where(PaymentTransaction.id.in_(newest))):
            latest_tx[row.order_id] = row
    return [
        _order_out(o, items.get(o.id, []), allocs.get(o.id, []), latest_tx.get(o.id))
        for o in orders
    ]


def _order_out(
    order: Order,
    items: list[OrderItem],
    allocs: list[OrderLotAllocation],
    latest_tx: PaymentTransaction | None,
) -> OrderOut:
    allocs_by_item: dict[int, list[OrderLotAllocationOut]] = {}
    for a in allocs:
        allocs_by_item.setdefault(a.order_item_id, []).append(
            OrderLotAllocationOut(
                id=a.id,
                lot_id=a.lot_id,
                batch_id=a.batch_id,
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
        channel=order.channel,
        source=order.source,
        status=order.status,
        status_label=(
            "Đã hoàn hàng" if _is_returned(order)
            else ORDER_STATUS_LABELS.get(order.status, order.status)
        ),
        is_returned=_is_returned(order),
        payment_method=order.payment_method,
        payment_method_label=PAYMENT_METHOD_LABELS.get(order.payment_method, order.payment_method),
        payment_status=order.payment_status,
        payment_status_label=PAYMENT_STATUS_LABELS.get(order.payment_status, order.payment_status),
        paid_at=order.paid_at,
        customer_id=order.customer_id,
        customer_name=order.customer_name,
        customer_phone=order.customer_phone,
        customer_email=order.customer_email,
        shipping_address=order.shipping_address,
        subtotal_amount=order.subtotal_amount,
        shipping_fee=order.shipping_fee,
        discount_amount=order.discount_amount,
        total_amount=order.total_amount,
        reservation_token=order.reservation_token,
        shipping_provider=order.shipping_provider,
        tracking_no=order.tracking_no,
        shipping_status=order.shipping_status,
        shipping_status_label=(
            SHIPPING_STATUS_LABELS.get(order.shipping_status, order.shipping_status)
            if order.shipping_status
            else None
        ),
        shipping_events=list(order.shipping_events or []),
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
                variant_id=it.variant_id,
                batch_id=it.batch_id,
                batch_code=it.batch_code,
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
        payment=_payment_summary_out(latest_tx),
    )


async def _available_by_product(db: AsyncSession, product_ids: list[int]) -> dict[int, Decimal]:
    """Tồn khả dụng còn hạn theo SKU, cùng điều kiện với lúc xác nhận đơn."""
    rows = (
        await db.execute(
            select(
                InventoryLot.product_id,
                func.coalesce(func.sum(InventoryLot.quantity_on_hand - InventoryLot.reserved_quantity), 0),
            )
            .where(
                InventoryLot.product_id.in_(product_ids),
                InventoryLot.quantity_on_hand > InventoryLot.reserved_quantity,
                or_(InventoryLot.expiry_date.is_(None), InventoryLot.expiry_date > date.today()),
                not_in_defective_warehouse(),
            )
            .group_by(InventoryLot.product_id)
        )
    ).all()
    return {pid: Decimal(str(qty)) for pid, qty in rows}


async def list_order_products(db: AsyncSession) -> list[OrderProductOption]:
    products = (
        await db.scalars(
            select(Product)
            .where(Product.is_active.is_(True), Product.product_type == "finished_good")
            .order_by(Product.sku)
        )
    ).all()
    if not products:
        return []

    avail_map = await _available_by_product(db, [p.id for p in products])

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


async def list_orders(
    db: AsyncSession,
    status: str | None = None,
    channel: str | None = None,
    payment_status: str | None = None,
    payment_method: str | None = None,
    source: str | None = None,
    search: str | None = None,
    limit: int | None = None,
    offset: int = 0,
) -> list[OrderOut]:
    stmt = select(Order).order_by(Order.id.desc())
    if status:
        stmt = stmt.where(Order.status == status.strip())
    if channel:
        stmt = stmt.where(Order.channel == channel.strip())
    if payment_status:
        stmt = stmt.where(Order.payment_status == payment_status.strip())
    if payment_method:
        stmt = stmt.where(Order.payment_method == payment_method.strip())
    if source:
        stmt = stmt.where(Order.source == source.strip())
    if search and search.strip():
        q = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Order.order_code.ilike(q),
                Order.customer_name.ilike(q),
                Order.customer_phone.ilike(q),
            )
        )
    if limit is not None:
        stmt = stmt.limit(limit)
    if offset:
        stmt = stmt.offset(offset)
    orders = (await db.scalars(stmt)).all()
    return await _build_orders_out(db, list(orders))


async def get_order(db: AsyncSession, order_id: int) -> OrderOut:
    order = await _get_order(db, order_id)
    return await _build_order_out(db, order)


# ---------------- T08.2: Tạo đơn hàng Storefront từ Giỏ đã giữ chỗ ----------------
async def create_ecom_order(
    db: AsyncSession,
    owner: CartOwner,
    body: EcomOrderCreateIn,
    ip: str | None,
    ecom_customer_id: int | None = None,
) -> OrderOut:
    if not owner.has_owner:
        raise UnprocessableError("Thiếu thông tin phiên giỏ hàng (X-Cart-Session)")

    now = datetime.now(UTC)

    # 1. Giải phóng các giữ chỗ quá hạn trước khi kiểm tra
    await cart_service._release_expired_in_tx(db, now)

    res_stmt = (
        select(InventoryReservation)
        .where(
            _owner_cart_filter(InventoryReservation, owner),
            InventoryReservation.status == "active",
            InventoryReservation.expires_at > now,
        )
        .order_by(InventoryReservation.id.asc())
        .with_for_update()
    )
    if body.reservation_token:
        res_stmt = res_stmt.where(InventoryReservation.reservation_token == body.reservation_token.strip())

    reservations = list((await db.scalars(res_stmt)).all())
    if not reservations:
        if body.reservation_token:
            raise ConflictError(
                "Phiên giữ chỗ tồn kho không tồn tại hoặc đã hết hạn 15 phút, vui lòng giữ chỗ lại"
            )
        # Chưa gọi /reserve trước -> tự động giữ chỗ FEFO cho các món được chọn trong giỏ
        reserve_out = await cart_service.reserve_cart(db, owner, item_ids=body.item_ids)
        reservations = list(
            (
                await db.scalars(
                    select(InventoryReservation)
                    .where(
                        _owner_cart_filter(InventoryReservation, owner),
                        InventoryReservation.reservation_token == reserve_out.reservation_token,
                        InventoryReservation.status == "active",
                    )
                    .order_by(InventoryReservation.id.asc())
                    .with_for_update()
                )
            ).all()
        )

    reserved_variant_ids = sorted({r.variant_id for r in reservations})
    active_token = reservations[0].reservation_token

    # 2. Đọc các dòng giỏ hàng tương ứng với các variant đã được giữ chỗ
    cart_stmt = (
        select(CartItem, ProductVariant, EcomProduct, Product)
        .join(ProductVariant, ProductVariant.id == CartItem.variant_id)
        .join(EcomProduct, EcomProduct.id == ProductVariant.ecom_product_id)
        .join(Product, Product.id == ProductVariant.product_id)
        .where(
            _owner_cart_filter(CartItem, owner),
            CartItem.variant_id.in_(reserved_variant_ids),
        )
        .order_by(CartItem.id.asc())
    )
    if body.item_ids is not None:
        cart_stmt = cart_stmt.where(CartItem.id.in_(body.item_ids))

    cart_rows = (await db.execute(cart_stmt)).all()
    if not cart_rows:
        raise UnprocessableError("Không tìm thấy sản phẩm tương ứng trong giỏ hàng để tạo đơn")

    # 3. Đọc thông tin Lô kho & Lô sản xuất (batch_id FEFO) cho toàn bộ reservation
    lot_ids = sorted({r.lot_id for r in reservations})
    lot_rows = (
        await db.execute(
            select(InventoryLot, ProductionBatch.batch_code)
            .outerjoin(ProductionBatch, ProductionBatch.id == InventoryLot.production_batch_id)
            .where(InventoryLot.id.in_(lot_ids))
        )
    ).all()
    lot_info: dict[int, tuple[InventoryLot, str | None]] = {
        lot.id: (lot, batch_code) for lot, batch_code in lot_rows
    }

    res_by_variant: dict[int, list[InventoryReservation]] = {}
    for r in reservations:
        res_by_variant.setdefault(r.variant_id, []).append(r)

    # 4. Tính tổng tiền đơn hàng
    subtotal = Decimal("0.00")
    prepared_lines: list[tuple[CartItem, ProductVariant, EcomProduct, Product, Decimal]] = []
    for ci, v, ep, sku_row in cart_rows:
        if ci.variant_id not in res_by_variant:
            continue
        line_total = (v.retail_price * Decimal(ci.quantity)).quantize(Decimal("0.01"))
        subtotal += line_total
        prepared_lines.append((ci, v, ep, sku_row, line_total))

    if not prepared_lines:
        raise ConflictError("Các sản phẩm được chọn chưa có phân bổ giữ chỗ hợp lệ")

    shipping_fee = body.shipping_fee.quantize(Decimal("0.01"))
    discount_amount = min(subtotal + shipping_fee, body.discount_amount.quantize(Decimal("0.01")))
    total_amount = max(Decimal("0.00"), (subtotal + shipping_fee - discount_amount).quantize(Decimal("0.01")))

    order_code = await _next_order_code(db, now.date())
    order = Order(
        order_code=order_code,
        order_type=body.channel,
        channel=body.channel,
        source="storefront",
        status="pending",
        session_id=None if owner.customer_id is not None else owner.session_id,
        customer_id=owner.customer_id,
        ecom_customer_id=ecom_customer_id,
        customer_name=body.customer_name,
        customer_phone=body.customer_phone,
        customer_email=body.customer_email.strip() if body.customer_email else None,
        shipping_address=body.shipping_address,
        subtotal_amount=subtotal,
        shipping_fee=shipping_fee,
        discount_amount=discount_amount,
        total_amount=total_amount,
        payment_method=body.payment_method,
        payment_status="unpaid",
        reservation_token=active_token,
        note=body.note.strip() if body.note else None,
        created_by_id=owner.customer_id,
    )
    db.add(order)
    await db.flush()

    # 5. Tạo order_items (gắn batch_id FEFO) & chuyển InventoryReservation -> OrderLotAllocation
    created_items: list[OrderItem] = []
    ordered_cart_ids: list[int] = []
    consumed_res_ids: set[int] = set()

    for pos, (ci, v, ep, sku_row, line_total) in enumerate(prepared_lines):
        ordered_cart_ids.append(ci.id)
        v_res_list = res_by_variant.get(ci.variant_id, [])
        primary_batch_id: int | None = None
        primary_batch_code: str | None = None
        for r in v_res_list:
            lot_pair = lot_info.get(r.lot_id)
            if lot_pair and lot_pair[0].production_batch_id is not None:
                primary_batch_id = lot_pair[0].production_batch_id
                primary_batch_code = lot_pair[1]
                break

        display_name = f"{ep.name} ({v.pack_label})" if v.pack_label else ep.name
        oi = OrderItem(
            order_id=order.id,
            product_id=v.product_id,
            variant_id=v.id,
            batch_id=primary_batch_id,
            batch_code=primary_batch_code or ep.default_batch_code,
            sku=sku_row.sku,
            product_name=display_name[:255],
            unit=sku_row.unit,
            quantity=Decimal(ci.quantity),
            unit_price=v.retail_price,
            line_total=line_total,
            position=pos,
        )
        db.add(oi)
        await db.flush()
        created_items.append(oi)

        for r in v_res_list:
            lot_pair = lot_info.get(r.lot_id)
            if not lot_pair:
                continue
            lot, _ = lot_pair
            db.add(
                OrderLotAllocation(
                    order_id=order.id,
                    order_item_id=oi.id,
                    lot_id=lot.id,
                    batch_id=lot.production_batch_id,
                    lot_code=lot.lot_code,
                    quantity=r.quantity,
                    status="reserved",
                )
            )
            db.add(
                StockMovement(
                    lot_id=lot.id,
                    movement_type="RESERVE",
                    quantity=r.quantity,
                    balance_after=lot.quantity_on_hand - lot.reserved_quantity,
                    reference_type="order",
                    reference_id=order.order_code,
                    note=f"Chuyển giữ chỗ giỏ hàng sang đơn {order.order_code}",
                    created_by_id=owner.customer_id,
                )
            )
            r.status = "converted"
            r.released_at = now
            consumed_res_ids.add(r.id)

    # Nếu trong phiên giữ chỗ còn dòng reservation nào không thuộc các món vừa đặt -> nhả trả tồn kho ngay
    leftover_res = [r for r in reservations if r.id not in consumed_res_ids]
    if leftover_res:
        await cart_service._release_reservations(db, leftover_res, now, "released")

    # 6. Xóa các món đã đặt khỏi giỏ hàng (giữ lại món khách không tích chọn)
    if ordered_cart_ids:
        await db.execute(delete(CartItem).where(CartItem.id.in_(ordered_cart_ids)))

    # 7. Khởi tạo giao dịch thanh toán đầu tiên (VietQR động / VNPay URL / MoMo URL / COD)
    tx_code = f"PAY-{now:%Y%m%d%H%M%S}-{uuid.uuid4().hex[:8].upper()}"
    init_data = build_provider_initiation(
        provider=body.payment_method,
        transaction_code=tx_code,
        order_code=order.order_code,
        amount=total_amount,
        client_ip=ip,
        return_url=body.return_url,
    )
    db.add(
        PaymentTransaction(
            order_id=order.id,
            transaction_code=tx_code,
            provider=body.payment_method,
            amount=total_amount,
            currency="VND",
            status="pending",
            transfer_content=init_data.transfer_content,
            qr_payload=init_data.qr_payload,
            qr_image_url=init_data.qr_image_url,
            payment_url=init_data.payment_url,
        )
    )
    await db.flush()

    await write_audit(
        db,
        user_id=owner.customer_id,
        action="create_ecom_order",
        entity="order",
        entity_id=str(order.id),
        after=_order_snapshot(order, created_items),
        ip=ip,
    )
    await db.commit()
    await db.refresh(order)
    return await _build_order_out(db, order)


async def get_ecom_order_by_code(
    db: AsyncSession,
    order_code: str,
    owner: CartOwner,
    ecom_customer_id: int | None = None,
) -> OrderOut:
    order = await db.scalar(select(Order).where(Order.order_code == order_code.strip()))
    if not order:
        raise NotFoundError("Không tìm thấy đơn hàng")

    # Kiểm tra quyền sở hữu đơn để không lộ SĐT/địa chỉ khách hàng khác
    if ecom_customer_id is not None and order.ecom_customer_id == ecom_customer_id:
        return await _build_order_out(db, order)
    if order.customer_id is not None:
        if owner.customer_id != order.customer_id:
            raise ForbiddenError("Bạn không có quyền xem đơn hàng này")
    elif order.session_id is not None:
        if owner.session_id != order.session_id:
            raise ForbiddenError("Phiên giỏ hàng không khớp với đơn hàng này")

    return await _build_order_out(db, order)


async def mark_order_paid_in_tx(
    db: AsyncSession,
    order: Order,
    now: datetime,
    *,
    provider: str,
    provider_txn_id: str | None = None,
    ip: str | None = None,
) -> None:
    """Trừ tồn kho thực tế khi thanh toán thành công & chuyển trạng thái đơn sang 'Đã thanh toán'."""
    items = list(
        (await db.scalars(select(OrderItem).where(OrderItem.order_id == order.id))).all()
    )
    before = _order_snapshot(order, items)

    reserved_allocs = list(
        (
            await db.scalars(
                select(OrderLotAllocation)
                .where(
                    OrderLotAllocation.order_id == order.id,
                    OrderLotAllocation.status == "reserved",
                )
                .order_by(OrderLotAllocation.lot_id.asc(), OrderLotAllocation.id.asc())
            )
        ).all()
    )

    if reserved_allocs:
        lot_ids = sorted({a.lot_id for a in reserved_allocs})
        lots = (
            await db.scalars(
                select(InventoryLot)
                .where(InventoryLot.id.in_(lot_ids))
                .order_by(InventoryLot.id.asc())
                .with_for_update()
            )
        ).all()
        lot_map = {l.id: l for l in lots}

        note = (
            f"Trừ tồn khi thanh toán {provider.upper()} thành công đơn {order.order_code}"
            + (f" (ref: {provider_txn_id})" if provider_txn_id else "")
        )
        for alloc in reserved_allocs:
            lot = lot_map.get(alloc.lot_id)
            if lot is None or lot.quantity_on_hand < alloc.quantity:
                raise ConflictError(
                    f"Lô {alloc.lot_code} không đủ tồn thực tế để trừ khi quyết toán đơn {order.order_code}"
                )
            lot.reserved_quantity = max(Decimal("0"), lot.reserved_quantity - alloc.quantity)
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
                    created_by_id=order.customer_id,
                )
            )

    order.payment_status = "paid"
    order.paid_at = now
    if order.status in ("pending", "confirmed"):
        order.status = "paid"
    await db.flush()

    await write_audit(
        db,
        user_id=order.customer_id,
        action="pay_order",
        entity="order",
        entity_id=str(order.id),
        before=before,
        after=_order_snapshot(order, items),
        ip=ip,
    )


# ---------------- Dự án 2 ERP + T08.3 Admin Quản trị Đơn hàng ----------------
async def _require_no_defective_lot(db: AsyncSession, order: Order) -> None:
    """Chặn đơn đang giữ hàng ở kho lỗi/hủy (giữ từ trước, hoặc kho bị đổi loại sau đó)."""
    lot_codes = (
        await db.scalars(
            select(InventoryLot.lot_code)
            .join(OrderLotAllocation, OrderLotAllocation.lot_id == InventoryLot.id)
            .where(
                OrderLotAllocation.order_id == order.id,
                OrderLotAllocation.status == "reserved",
                ~not_in_defective_warehouse(),
            )
        )
    ).all()
    if lot_codes:
        raise UnprocessableError(
            f"Lô {', '.join(sorted(set(lot_codes)))} đang giữ cho đơn này nằm trong kho lỗi/hủy; "
            "hãy hủy đơn và tạo đơn mới"
        )


def _require_valid_web_discount(order: Order) -> None:
    """Web chưa có mã giảm giá, nên đơn web có giảm giá là số bị chèn khi gọi API đặt hàng."""
    if order.source == "storefront" and order.discount_amount > 0:
        raise UnprocessableError(
            f"Đơn {order.order_code} đặt từ web có giảm giá không hợp lệ (web chưa có mã giảm giá). Hãy hủy đơn."
        )


async def _reserve_fefo(
    db: AsyncSession, order: Order, items: list[OrderItem], actor_id: int, note: str
) -> None:
    """Giữ chỗ FEFO cho các dòng đơn. Người gọi phải lock_product_lots trước."""
    today = date.today()
    for item in items:
        lots = (
            await db.scalars(
                select(InventoryLot)
                .where(
                    InventoryLot.product_id == item.product_id,
                    InventoryLot.quantity_on_hand > InventoryLot.reserved_quantity,
                    or_(InventoryLot.expiry_date.is_(None), InventoryLot.expiry_date > today),
                    not_in_defective_warehouse(),
                )
                .order_by(
                    InventoryLot.expiry_date.is_(None),
                    InventoryLot.expiry_date.asc(),
                    InventoryLot.received_date.asc(),
                    InventoryLot.id.asc(),
                )
                .with_for_update()
                .execution_options(populate_existing=True)
            )
        ).all()
        avail_total = sum((l.quantity_on_hand - l.reserved_quantity for l in lots), Decimal("0"))
        if avail_total < item.quantity:
            raise UnprocessableError(
                f"Không đủ tồn khả dụng còn hạn cho {item.sku} · {item.product_name}: "
                f"cần {item.quantity.normalize():f} {item.unit}, hiện có {avail_total.normalize():f} {item.unit}"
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
            if item.batch_id is None and lot.production_batch_id is not None:
                item.batch_id = lot.production_batch_id
            db.add(
                OrderLotAllocation(
                    order_id=order.id,
                    order_item_id=item.id,
                    lot_id=lot.id,
                    batch_id=lot.production_batch_id,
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
                    created_by_id=actor_id,
                )
            )
            remaining -= take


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

    # Khóa lô trước khi đếm tồn: hai đơn tạo cùng lúc phải xếp hàng, đơn sau thấy số đã bị giữ
    wanted: dict[int, Decimal] = {}
    for item in body.items:
        wanted[item.product_id] = wanted.get(item.product_id, Decimal("0")) + item.quantity
    await lock_product_lots(db, list(wanted))
    available = await _available_by_product(db, list(wanted))
    short = [
        f"{by_id[pid].sku} · {by_id[pid].name}: cần {qty.normalize():f} {by_id[pid].unit}, "
        f"hiện có {available.get(pid, Decimal('0')).normalize():f} {by_id[pid].unit}"
        for pid, qty in wanted.items()
        if qty > available.get(pid, Decimal("0"))
    ]
    if short:
        raise UnprocessableError(f"Không đủ tồn khả dụng còn hạn cho {'; '.join(short)}")

    await xact_lock(db, ORDER_CODE)  # giữ tới khi commit để 2 đơn ERP không lấy cùng một mã
    order_code = await _next_order_code(db, date.today())
    total_amount = sum(
        ((it.quantity * it.unit_price).quantize(Decimal("0.01")) for it in body.items),
        Decimal("0.00"),
    )

    order = Order(
        order_code=order_code,
        order_type=body.order_type,
        channel=body.order_type,
        source="erp",
        status="pending",
        customer_name=body.customer_name.strip(),
        customer_phone=body.customer_phone.strip() if body.customer_phone else None,
        shipping_address=body.shipping_address.strip() if body.shipping_address else None,
        subtotal_amount=total_amount,
        shipping_fee=Decimal("0.00"),
        discount_amount=Decimal("0.00"),
        total_amount=total_amount,
        payment_method="cod",
        payment_status="unpaid",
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

    await _reserve_fefo(db, order, created_items, actor.id, f"Giữ chỗ FEFO cho đơn {order.order_code}")
    await db.flush()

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
    order = await _get_order(db, order_id, lock=True)
    if order.status not in ("pending", "paid"):
        raise UnprocessableError("Chỉ có thể xác nhận đơn hàng đang ở trạng thái Mới tạo hoặc Đã thanh toán")
    _require_valid_web_discount(order)

    items = (
        await db.scalars(
            select(OrderItem).where(OrderItem.order_id == order.id).order_by(OrderItem.position)
        )
    ).all()
    if not items:
        raise UnprocessableError("Đơn hàng chưa có sản phẩm")

    before = _order_snapshot(order, list(items))
    existing_allocs = (
        await db.scalars(select(OrderLotAllocation).where(OrderLotAllocation.order_id == order.id))
    ).all()

    if not existing_allocs:
        # Đơn tạo trước khi có giữ chỗ ngay lúc tạo: giữ bù tại đây
        await lock_product_lots(db, [item.product_id for item in items])
        note = body.note.strip() if body.note else f"Giữ chỗ FEFO cho đơn {order.order_code}"
        await _reserve_fefo(db, order, list(items), actor.id, note)
    elif order.source == "erp":
        # Hàng giữ từ lúc tạo đơn có thể đã hết hạn trong khi chờ xác nhận
        expired = (
            await db.scalars(
                select(InventoryLot.lot_code)
                .join(OrderLotAllocation, OrderLotAllocation.lot_id == InventoryLot.id)
                .where(
                    OrderLotAllocation.order_id == order.id,
                    OrderLotAllocation.status == "reserved",
                    InventoryLot.expiry_date <= date.today(),
                )
            )
        ).all()
        if expired:
            raise UnprocessableError(
                f"Lô {', '.join(sorted(set(expired)))} đang giữ cho đơn này đã hết hạn; hãy hủy đơn và tạo đơn mới"
            )
        await _require_no_defective_lot(db, order)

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
    order = await _get_order(db, order_id, lock=True)
    if order.status not in ("confirmed", "paid"):
        raise UnprocessableError("Chỉ có thể xuất giao đơn hàng đã xác nhận hoặc đã thanh toán")
    _require_valid_web_discount(order)

    items = (
        await db.scalars(select(OrderItem).where(OrderItem.order_id == order.id))
    ).all()
    all_allocs = (
        await db.scalars(
            select(OrderLotAllocation)
            .where(OrderLotAllocation.order_id == order.id)
            .order_by(OrderLotAllocation.id)
        )
    ).all()
    if not all_allocs:
        raise UnprocessableError("Đơn hàng chưa có phân bổ giữ chỗ kho")
    if order.source == "erp":
        await _require_no_defective_lot(db, order)
    await require_ship_scan(db, order.id)
    await require_issue_note(db, order.id)

    before = _order_snapshot(order, list(items))
    reserved_allocs = [a for a in all_allocs if a.status == "reserved"]

    # Nếu chưa trừ tồn (đơn COD / đơn ERP), xuất kho trừ tồn ngay lúc giao; nếu đơn online đã trừ lúc thanh toán thì không trừ trùng
    if reserved_allocs:
        note = body.note.strip() if body.note else f"Xuất kho giao đơn {order.order_code}"
        lot_ids = sorted({a.lot_id for a in reserved_allocs})
        lots = (
            await db.scalars(
                select(InventoryLot)
                .where(InventoryLot.id.in_(lot_ids))
                .order_by(InventoryLot.id.asc())
                .with_for_update()
            )
        ).all()
        lot_map = {l.id: l for l in lots}

        for alloc in reserved_allocs:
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
    order = await _get_order(db, order_id, lock=True)
    if order.status != "shipping":
        raise UnprocessableError("Chỉ có thể hoàn thành đơn hàng đang giao")

    items = (await db.scalars(select(OrderItem).where(OrderItem.order_id == order.id))).all()
    before = _order_snapshot(order, list(items))
    now = datetime.now(timezone.utc)
    order.status = "completed"
    order.completed_at = now

    # Đơn COD hoàn tất giao hàng -> tự động ghi nhận đã thu tiền COD
    if order.payment_method == "cod" and order.payment_status != "paid":
        order.payment_status = "paid"
        order.paid_at = now
        cod_tx = await db.scalar(
            select(PaymentTransaction)
            .where(PaymentTransaction.order_id == order.id, PaymentTransaction.provider == "cod")
            .order_by(PaymentTransaction.id.desc())
            .limit(1)
        )
        if cod_tx:
            cod_tx.status = "succeeded"
            cod_tx.paid_at = now

    # Tự động tích điểm & nâng hạng thành viên khi đơn hoàn tất (T11.4)
    await award_order_completed_points_in_tx(db, order)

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


async def _cancel_order_in_tx(
    db: AsyncSession,
    order: Order,
    *,
    actor_id: int | None,
    note: str,
    ip: str | None,
) -> OrderOut:
    items = (await db.scalars(select(OrderItem).where(OrderItem.order_id == order.id))).all()
    before = _order_snapshot(order, list(items))

    allocs = (
        await db.scalars(
            select(OrderLotAllocation)
            .where(
                OrderLotAllocation.order_id == order.id,
                OrderLotAllocation.status.in_(("reserved", "issued")),
            )
            .order_by(OrderLotAllocation.lot_id.asc(), OrderLotAllocation.id.asc())
        )
    ).all()
    if allocs:
        lot_ids = sorted({a.lot_id for a in allocs})
        lots = (
            await db.scalars(
                select(InventoryLot)
                .where(InventoryLot.id.in_(lot_ids))
                .order_by(InventoryLot.id.asc())
                .with_for_update()
            )
        ).all()
        lot_map = {l.id: l for l in lots}
        for alloc in allocs:
            lot = lot_map[alloc.lot_id]
            if alloc.status == "reserved":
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
                        created_by_id=actor_id,
                    )
                )
            elif alloc.status == "issued":
                lot.quantity_on_hand += alloc.quantity
                alloc.status = "restored"
                db.add(
                    StockMovement(
                        lot_id=lot.id,
                        movement_type="IN",
                        quantity=alloc.quantity,
                        balance_after=lot.quantity_on_hand,
                        reference_type="order_cancel",
                        reference_id=order.order_code,
                        note=note,
                        created_by_id=actor_id,
                    )
                )

    if order.payment_status == "paid":
        order.payment_status = "refunded"
        paid_txs = (
            await db.scalars(
                select(PaymentTransaction).where(
                    PaymentTransaction.order_id == order.id,
                    PaymentTransaction.status == "succeeded",
                )
            )
        ).all()
        for tx in paid_txs:
            tx.status = "refunded"

    order.status = "cancelled"
    order.cancelled_at = datetime.now(timezone.utc)
    await db.flush()
    if actor_id is not None:
        await write_audit(
            db,
            user_id=actor_id,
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


async def cancel_order(
    db: AsyncSession, actor: User, order_id: int, body: OrderActionIn, ip: str | None
) -> OrderOut:
    order = await _get_order(db, order_id, lock=True)
    if order.status not in ("pending", "confirmed", "paid"):
        raise UnprocessableError(
            "Chỉ có thể hủy đơn hàng ở trạng thái Mới tạo, Đã thanh toán hoặc Đã xác nhận"
        )
    note = body.note.strip() if body.note else f"Hoàn tồn kho do hủy đơn {order.order_code}"
    return await _cancel_order_in_tx(db, order, actor_id=actor.id, note=note, ip=ip)


async def cancel_ecom_order_by_code(
    db: AsyncSession,
    order_code: str,
    owner: CartOwner,
    note: str | None = None,
    ip: str | None = None,
    ecom_customer_id: int | None = None,
) -> OrderOut:
    """Khách hàng tự hủy đơn khi đơn chưa được Admin xác nhận / chưa xuất kho."""
    order = await db.scalar(
        select(Order).where(Order.order_code == order_code.strip()).with_for_update()
    )
    if not order:
        raise NotFoundError("Không tìm thấy đơn hàng")

    if ecom_customer_id is not None and order.ecom_customer_id == ecom_customer_id:
        pass
    elif order.customer_id is not None:
        if owner.customer_id != order.customer_id:
            raise ForbiddenError("Bạn không có quyền hủy đơn hàng này")
    elif order.session_id is not None:
        if owner.session_id != order.session_id:
            raise ForbiddenError("Phiên giỏ hàng không khớp với đơn hàng này")

    if order.status not in ("pending", "paid"):
        raise UnprocessableError(
            "Đơn hàng đã được xác nhận hoặc đang giao, vui lòng liên hệ CSKH để được hỗ trợ"
        )

    reason = note.strip() if note and note.strip() else f"Khách hàng tự hủy đơn {order.order_code}"
    return await _cancel_order_in_tx(db, order, actor_id=None, note=reason, ip=ip)


def _create_guest_track_token(norm_phone: str) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": norm_phone,
        "type": "guest_track",
        "iat": now.timestamp(),
        "exp": now + timedelta(minutes=30),
    }
    return jwt.encode(payload, settings.secret_key, algorithm="HS256")


def _decode_guest_track_phone(track_token: str) -> str:
    try:
        payload = decode_token(track_token)
    except jwt.PyJWTError:
        raise UnauthorizedError("Phiên tra cứu đã hết hạn, vui lòng xác thực lại OTP")
    if payload.get("type") != "guest_track" or not payload.get("sub"):
        raise UnauthorizedError("Phiên tra cứu không hợp lệ")
    return str(payload["sub"])


async def request_track_otp(phone: str) -> EcomTrackOtpRequestOut:
    """Gửi OTP tra cứu đơn hàng cho khách vãng lai (KHÔNG tạo tài khoản)."""
    norm = normalize_vn_phone(phone)
    if not norm or not re.fullmatch(r"(03|05|07|08|09)\d{8}", norm):
        raise UnprocessableError(
            "Số điện thoại phải gồm 10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09"
        )
    code, ttl = await otp_store.issue_otp(f"track:{norm}")
    return EcomTrackOtpRequestOut(
        sent=True,
        phone=norm,
        expires_in_seconds=ttl,
        dev_otp=code if settings.otp_dev_echo else None,
        message=f"Đã gửi mã xác thực tra cứu đơn tới {norm} (hiệu lực {ttl // 60} phút)",
    )


async def verify_track_otp_and_list_orders(
    db: AsyncSession, phone: str, otp: str
) -> EcomTrackOrdersOut:
    """Xác thực OTP và trả về danh sách đơn hàng của SĐT đó (KHÔNG tạo tài khoản)."""
    norm = normalize_vn_phone(phone)
    if not norm:
        raise UnprocessableError("Số điện thoại không hợp lệ")
    ok, err_msg = await otp_store.verify_otp(f"track:{norm}", otp.strip())
    if not ok:
        raise UnprocessableError(err_msg)

    # Tìm tất cả đơn hàng khớp SĐT (cả dạng 0... và +84...)
    alt_84 = f"+84{norm[1:]}" if norm.startswith("0") else norm
    rows = (
        await db.scalars(
            select(Order)
            .where(Order.customer_phone.in_([norm, alt_84]))
            .order_by(Order.created_at.desc(), Order.id.desc())
            .limit(50)
        )
    ).all()
    orders_out = [await _build_order_out(db, o) for o in rows]
    return EcomTrackOrdersOut(
        phone=norm,
        track_token=_create_guest_track_token(norm),
        orders=orders_out,
    )


async def cancel_ecom_order_by_track_token(
    db: AsyncSession, order_code: str, track_token: str, note: str | None, ip: str | None
) -> OrderOut:
    """Khách vãng lai tự hủy đơn trong phiên tra cứu OTP (chưa xác nhận / chưa giao)."""
    norm_phone = _decode_guest_track_phone(track_token)
    order = await db.scalar(
        select(Order).where(Order.order_code == order_code.strip()).with_for_update()
    )
    if not order or normalize_vn_phone(order.customer_phone) != norm_phone:
        raise NotFoundError("Không tìm thấy đơn hàng thuộc số điện thoại này")
    if order.status not in ("pending", "paid"):
        raise UnprocessableError(
            "Đơn hàng đã được xác nhận hoặc đang giao, vui lòng liên hệ CSKH để được hỗ trợ"
        )
    reason = note.strip() if note and note.strip() else f"Khách vãng lai hủy đơn {order.order_code}"
    return await _cancel_order_in_tx(db, order, actor_id=None, note=reason, ip=ip)


async def delete_order(db: AsyncSession, actor: User, order_id: int, ip: str | None) -> None:
    order = await _get_order(db, order_id, lock=True)
    if order.status != "pending" or order.payment_status == "paid":
        raise ConflictError("Chỉ có thể xóa đơn hàng chưa thanh toán đang ở trạng thái Mới tạo")

    # Nhả giữ chỗ của đơn đang xóa
    reserved_allocs = (
        await db.scalars(
            select(OrderLotAllocation).where(
                OrderLotAllocation.order_id == order.id,
                OrderLotAllocation.status == "reserved",
            )
        )
    ).all()
    if reserved_allocs:
        lot_ids = sorted({a.lot_id for a in reserved_allocs})
        lots = (
            await db.scalars(
                select(InventoryLot)
                .where(InventoryLot.id.in_(lot_ids))
                .order_by(InventoryLot.id.asc())
                .with_for_update()
            )
        ).all()
        lot_map = {l.id: l for l in lots}
        for alloc in reserved_allocs:
            lot = lot_map.get(alloc.lot_id)
            if lot is not None:
                lot.reserved_quantity = max(Decimal("0"), lot.reserved_quantity - alloc.quantity)
                db.add(
                    StockMovement(
                        lot_id=lot.id,
                        movement_type="RELEASE",
                        quantity=alloc.quantity,
                        balance_after=lot.quantity_on_hand - lot.reserved_quantity,
                        reference_type="order",
                        reference_id=order.order_code,
                        note=f"Nhả giữ chỗ do xóa đơn {order.order_code}",
                        created_by_id=actor.id,
                    )
                )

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


# ---------------- FR-ERP-01: gộp đơn, phiếu nhặt hàng, hoàn hàng ----------------
def _recipient(order: Order) -> tuple[str, str, str]:
    return tuple(
        " ".join((value or "").split()).casefold()
        for value in (order.customer_name, order.customer_phone, order.shipping_address)
    )


async def merge_orders(
    db: AsyncSession, actor: User, body: OrderMergeIn, ip: str | None
) -> OrderOut:
    """Gộp đơn ERP cùng người nhận vào đơn cũ nhất; hàng đã giữ chỗ chuyển theo, tồn kho không đổi."""
    ids = sorted(body.order_ids)
    orders = [await _get_order(db, order_id, lock=True) for order_id in ids]  # khóa theo id tăng dần
    target, others = orders[0], orders[1:]

    for o in orders:
        if o.source != "erp":
            raise UnprocessableError(f"{o.order_code} là đơn từ web bán hàng nên không gộp được")
        if o.status not in ("pending", "confirmed"):
            raise UnprocessableError(f"{o.order_code} không còn ở trạng thái Mới tạo hoặc Đã xác nhận")
        if o.payment_status != "unpaid":
            raise UnprocessableError(f"{o.order_code} đã thu tiền nên không gộp được")
        if o.tracking_no:
            raise UnprocessableError(f"{o.order_code} đã có vận đơn nên không gộp được")
        if (
            _recipient(o) != _recipient(target)
            or o.order_type != target.order_type
            or o.payment_method != target.payment_method
        ):
            raise UnprocessableError(
                "Chỉ gộp được các đơn cùng kênh, cùng tên khách, số điện thoại và địa chỉ giao"
            )
    if await db.scalar(select(PaymentTransaction.id).where(PaymentTransaction.order_id.in_(ids)).limit(1)):
        raise UnprocessableError("Đơn đã có giao dịch thanh toán nên không gộp được")

    items = list(
        (
            await db.scalars(
                select(OrderItem)
                .where(OrderItem.order_id.in_(ids))
                .order_by(OrderItem.order_id, OrderItem.position)
            )
        ).all()
    )
    allocs = list(
        (await db.scalars(select(OrderLotAllocation).where(OrderLotAllocation.order_id.in_(ids)))).all()
    )
    held: dict[int, Decimal] = {}
    for a in allocs:
        if a.status == "reserved":
            held[a.order_item_id] = held.get(a.order_item_id, Decimal("0")) + a.quantity
    codes = {o.id: o.order_code for o in orders}
    for item in items:
        if held.get(item.id, Decimal("0")) != item.quantity:
            raise UnprocessableError(
                f"Đơn {codes[item.order_id]} chưa giữ đủ hàng; hãy xác nhận đơn đó trước rồi gộp"
            )

    before = {
        "orders": [_order_snapshot(o, [i for i in items if i.order_id == o.id]) for o in orders]
    }
    position = max((i.position for i in items if i.order_id == target.id), default=-1)
    for item in items:
        if item.order_id != target.id:
            position += 1
            item.order_id = target.id
            item.position = position
    for a in allocs:
        a.order_id = target.id
        # gộp đơn thì lấy hàng lại, phải quét lại từ đầu
        a.scanned_at = a.scanned_code = None

    for field in ("subtotal_amount", "shipping_fee", "discount_amount", "total_amount"):
        setattr(target, field, sum((getattr(o, field) for o in orders), Decimal("0.00")))
    if any(o.status == "pending" for o in orders):
        target.status = "pending"
        target.confirmed_by_id = None
        target.confirmed_at = None
    for o in others:
        if o.note:
            target.note = _add_note(o.note, target.note) if target.note else o.note[:1000]
    merged_codes = ", ".join(o.order_code for o in others)
    target.note = _add_note(target.note, f"Gộp từ {merged_codes}")

    now = datetime.now(UTC)
    for o in others:
        o.status = "cancelled"
        o.cancelled_at = now
        o.subtotal_amount = o.shipping_fee = o.discount_amount = o.total_amount = Decimal("0.00")
        o.note = _add_note(o.note, f"Đã gộp vào {target.order_code}")
    await db.flush()

    target_items = sorted(items, key=lambda i: i.position)
    await write_audit(
        db,
        user_id=actor.id,
        action="merge_orders",
        entity="order",
        entity_id=str(target.id),
        before=before,
        after={**_order_snapshot(target, target_items), "merged": [o.order_code for o in others]},
        ip=ip,
    )
    await db.commit()
    await db.refresh(target)
    return await _build_order_out(db, target)


async def pick_list(db: AsyncSession, order_ids: list[int]) -> PickListOut:
    """Phiếu nhặt hàng theo mã lô cho một hay nhiều đơn: cộng dồn theo lô, xếp theo kho và kệ."""
    ids = sorted(set(order_ids))
    if not ids or len(ids) > 100:
        raise UnprocessableError("Chọn từ 1 đến 100 đơn để lập phiếu nhặt hàng")
    orders = list((await db.scalars(select(Order).where(Order.id.in_(ids)).order_by(Order.id))).all())
    if len(orders) != len(ids):
        raise NotFoundError("Không tìm thấy đơn hàng")
    blocked = [o.order_code for o in orders if o.status not in ("confirmed", "paid")]
    if blocked:
        raise UnprocessableError(
            f"Chỉ lập phiếu nhặt cho đơn Đã xác nhận hoặc Đã thanh toán: {', '.join(blocked)}"
        )
    for order in orders:
        _require_valid_web_discount(order)

    rows = (
        await db.execute(
            select(OrderLotAllocation, InventoryLot, Product, Warehouse.name, Bin.code, ProductionBatch.batch_code)
            .join(InventoryLot, InventoryLot.id == OrderLotAllocation.lot_id)
            .join(Product, Product.id == InventoryLot.product_id)
            .join(Warehouse, Warehouse.id == InventoryLot.warehouse_id)
            .outerjoin(Bin, Bin.id == InventoryLot.bin_id)
            .outerjoin(ProductionBatch, ProductionBatch.id == InventoryLot.production_batch_id)
            .where(
                OrderLotAllocation.order_id.in_(ids),
                OrderLotAllocation.status.in_(("reserved", "issued")),
            )
            .order_by(OrderLotAllocation.order_id, OrderLotAllocation.id)
        )
    ).all()

    codes = {o.id: o.order_code for o in orders}
    lines: dict[int, dict] = {}
    for alloc, lot, product, warehouse_name, bin_code, batch_code in rows:
        line = lines.setdefault(
            lot.id,
            {
                "lot_id": lot.id,
                "lot_code": lot.lot_code,
                "batch_code": batch_code,
                "expiry_date": lot.expiry_date,
                "warehouse_name": warehouse_name,
                "bin_code": bin_code,
                "sku": product.sku,
                "product_name": product.name,
                "unit": product.unit,
                "shares": {},
            },
        )
        code = codes[alloc.order_id]
        line["shares"][code] = line["shares"].get(code, Decimal("0")) + alloc.quantity

    ordered = sorted(
        lines.values(),
        key=lambda x: (x["warehouse_name"], x["bin_code"] or "", x["sku"], x["expiry_date"] or date.max, x["lot_code"]),
    )
    return PickListOut(
        orders=[PickListOrderOut(id=o.id, order_code=o.order_code, customer_name=o.customer_name) for o in orders],
        lines=[
            PickListLineOut(
                **{k: v for k, v in line.items() if k != "shares"},
                quantity=sum(line["shares"].values(), Decimal("0")),
                orders=[PickListShareOut(order_code=c, quantity=q) for c, q in line["shares"].items()],
            )
            for line in ordered
        ],
    )


async def _mark_refunded(db: AsyncSession, order: Order) -> None:
    order.payment_status = "refunded"
    for tx in await db.scalars(
        select(PaymentTransaction).where(
            PaymentTransaction.order_id == order.id, PaymentTransaction.status == "succeeded"
        )
    ):
        tx.status = "refunded"


async def update_recipient(
    db: AsyncSession, actor: User, order_id: int, body: OrderRecipientIn, ip: str | None
) -> OrderOut:
    """Sửa SĐT, địa chỉ khi hàng còn trong kho và chưa có vận đơn."""
    order = await _get_order(db, order_id, lock=True)
    if order.status not in ("pending", "confirmed", "paid") or order.tracking_no:
        raise UnprocessableError(
            "Đơn đã xuất kho, đã hủy hoặc đã có vận đơn nên không sửa được nơi nhận"
        )

    before = {"customer_phone": order.customer_phone, "shipping_address": order.shipping_address}
    order.customer_phone = body.customer_phone or order.customer_phone
    order.shipping_address = body.shipping_address or order.shipping_address
    await write_audit(
        db,
        user_id=actor.id,
        action="update_order_recipient",
        entity="order",
        entity_id=str(order.id),
        before=before,
        after={"customer_phone": order.customer_phone, "shipping_address": order.shipping_address},
        ip=ip,
    )
    await db.commit()
    await db.refresh(order)
    return await _build_order_out(db, order)


async def return_order(
    db: AsyncSession, actor: User, order_id: int, body: OrderReturnIn, ip: str | None
) -> OrderOut:
    """Hoàn cả đơn đã xuất kho: nhập lại đúng lô đã xuất, hoặc bỏ nếu hàng hỏng."""
    order = await _get_order(db, order_id, lock=True)
    if order.status not in ("shipping", "completed"):
        raise UnprocessableError("Chỉ ghi nhận hoàn hàng cho đơn đang giao hoặc đã hoàn thành")
    if body.refunded and order.payment_status != "paid":
        raise UnprocessableError("Đơn chưa thu tiền nên không có khoản nào để hoàn")

    items = list((await db.scalars(select(OrderItem).where(OrderItem.order_id == order.id))).all())
    before = _order_snapshot(order, items)
    allocs = list(
        (
            await db.scalars(
                select(OrderLotAllocation)
                .where(OrderLotAllocation.order_id == order.id, OrderLotAllocation.status == "issued")
                .order_by(OrderLotAllocation.lot_id, OrderLotAllocation.id)
            )
        ).all()
    )
    if body.restock and allocs:
        lots = await db.scalars(
            select(InventoryLot)
            .where(InventoryLot.id.in_(sorted({a.lot_id for a in allocs})))
            .order_by(InventoryLot.id)
            .with_for_update()
        )
        lot_map = {lot.id: lot for lot in lots}
        for a in allocs:
            lot = lot_map[a.lot_id]
            lot.quantity_on_hand += a.quantity
            a.status = "restored"
            db.add(
                StockMovement(
                    lot_id=lot.id,
                    movement_type="IN",
                    quantity=a.quantity,
                    balance_after=lot.quantity_on_hand,
                    reference_type="order_return",
                    reference_id=order.order_code,
                    note=f"Nhập lại kho do hoàn đơn {order.order_code}: {body.reason}"[:500],
                    created_by_id=actor.id,
                )
            )
    elif not body.restock:
        for a in allocs:
            a.status = "discarded"

    if body.refunded:
        await _mark_refunded(db, order)
    order.status = "cancelled"
    order.cancelled_at = datetime.now(UTC)
    if order.tracking_no:
        order.shipping_status = "returned"
    how = "đã nhập lại kho" if body.restock else "không nhập lại kho"
    order.note = _add_note(order.note, f"Hoàn hàng ({how}): {body.reason}")
    await db.flush()

    await write_audit(
        db,
        user_id=actor.id,
        action="return_order",
        entity="order",
        entity_id=str(order.id),
        before=before,
        after={**_order_snapshot(order, items), "reason": body.reason, "restock": body.restock},
        ip=ip,
    )
    await db.commit()
    await db.refresh(order)
    return await _build_order_out(db, order)


async def refund_returned_order(db: AsyncSession, actor: User, order_id: int, ip: str | None) -> OrderOut:
    """Ghi nhận đã trả tiền cho khách sau, khi hàng hoàn về trước tiền."""
    order = await _get_order(db, order_id, lock=True)
    if not _is_returned(order) or order.payment_status != "paid":
        raise UnprocessableError("Chỉ ghi nhận hoàn tiền cho đơn đã hoàn hàng mà chưa trả lại tiền")
    items = list((await db.scalars(select(OrderItem).where(OrderItem.order_id == order.id))).all())
    before = _order_snapshot(order, items)
    await _mark_refunded(db, order)
    await db.flush()
    await write_audit(
        db,
        user_id=actor.id,
        action="refund_order",
        entity="order",
        entity_id=str(order.id),
        before=before,
        after=_order_snapshot(order, items),
        ip=ip,
    )
    await db.commit()
    await db.refresh(order)
    return await _build_order_out(db, order)
