from collections.abc import Mapping
from datetime import UTC, datetime
from decimal import Decimal

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import ConflictError, NotFoundError, UnauthorizedError, UnprocessableError
from app.modules.audit.service import write_audit
from app.modules.cart.models import CartItem
from app.modules.cart.service import CartOwner
from app.modules.customers.loyalty import award_order_completed_points_in_tx
from app.modules.ecom_catalog.models import ProductVariant
from app.modules.inventory.models import InventoryLot, StockMovement
from app.modules.orders.models import (
    SHIPPING_STATUS_LABELS,
    Order,
    OrderItem,
    OrderLotAllocation,
)
from app.modules.payments.models import PaymentTransaction
from app.modules.shipping.providers import (
    CreateShipmentRequest,
    ShippingRateRequest,
    get_shipping_provider,
    list_shipping_providers,
)
from app.modules.shipping.schemas import (
    CreateShipmentIn,
    ShipmentCreatedOut,
    ShippingCalculateIn,
    ShippingCalculateOut,
    ShippingQuoteOut,
    ShippingWebhookAckOut,
    TrackingEventOut,
    TrackingOut,
)
from app.modules.users.models import User


def _owner_cart_filter(model, owner: CartOwner):
    if owner.customer_id is not None:
        return model.customer_id == owner.customer_id
    return (model.session_id == owner.session_id) & (model.customer_id.is_(None))


def _parse_address_parts(
    full_address: str | None,
    explicit_province: str | None,
    explicit_district: str | None,
    explicit_ward: str | None,
) -> tuple[str, str, str]:
    parts = [p.strip() for p in (full_address or "").split(",") if p.strip()]
    province = (explicit_province or (parts[-1] if parts else settings.shipping_origin_province)).strip()
    district = (
        explicit_district
        or (parts[-2] if len(parts) >= 2 else settings.shipping_origin_district)
    ).strip()
    ward = (explicit_ward or (parts[-3] if len(parts) >= 3 else "Phường 1")).strip()
    return province, district, ward


async def _resolve_weight_and_value(
    db: AsyncSession, owner: CartOwner, body: ShippingCalculateIn
) -> tuple[int, Decimal]:
    order_value = body.order_value

    if body.weight_grams is not None:
        return max(100, body.weight_grams), order_value

    if body.items:
        v_ids = sorted({it.variant_id for it in body.items})
        variants = (
            await db.scalars(select(ProductVariant).where(ProductVariant.id.in_(v_ids)))
        ).all()
        v_map = {v.id: v for v in variants}
        missing = [vid for vid in v_ids if vid not in v_map]
        if missing:
            raise UnprocessableError(f"Không tìm thấy biến thể sản phẩm ID: {', '.join(map(str, missing))}")
        total_w = 0
        computed_val = Decimal("0.00")
        for it in body.items:
            v = v_map[it.variant_id]
            total_w += max(50, v.weight_grams or 200) * it.quantity
            computed_val += (v.retail_price * Decimal(it.quantity)).quantize(Decimal("0.01"))
        return max(100, total_w), (order_value if order_value > 0 else computed_val)

    if owner.has_owner:
        rows = (
            await db.execute(
                select(CartItem, ProductVariant)
                .join(ProductVariant, ProductVariant.id == CartItem.variant_id)
                .where(_owner_cart_filter(CartItem, owner))
            )
        ).all()
        if rows:
            total_w = sum(max(50, v.weight_grams or 200) * ci.quantity for ci, v in rows)
            computed_val = sum(
                ((v.retail_price * Decimal(ci.quantity)).quantize(Decimal("0.01")) for ci, v in rows),
                Decimal("0.00"),
            )
            return max(100, total_w), (order_value if order_value > 0 else computed_val)

    raise UnprocessableError("Vui lòng cung cấp tổng khối lượng (weight_grams), danh sách items hoặc giỏ hàng có sản phẩm")


# ---------------- T09.3: Tính phí ship tự động theo weight_grams & địa chỉ ----------------
async def calculate_shipping(
    db: AsyncSession, owner: CartOwner, body: ShippingCalculateIn
) -> ShippingCalculateOut:
    total_weight, order_value = await _resolve_weight_and_value(db, owner, body)
    req = ShippingRateRequest(
        province=body.province,
        district=body.district,
        ward=body.ward,
        address=body.address,
        weight_grams=total_weight,
        order_value=order_value,
        ghn_to_district_id=body.ghn_to_district_id,
        ghn_to_ward_code=body.ghn_to_ward_code,
    )

    providers = (
        [get_shipping_provider(body.provider)]
        if body.provider
        else list_shipping_providers()
    )

    quotes: list[ShippingQuoteOut] = []
    for p in providers:
        try:
            q = await p.calculate_fee(req)
        except httpx.HTTPError as exc:
            raise UnprocessableError(f"Lỗi kết nối đơn vị vận chuyển {p.display_name}: {exc}") from exc
        quotes.append(
            ShippingQuoteOut(
                provider=q.provider,
                provider_name=q.provider_name,
                service_name=q.service_name,
                fee=q.fee,
                insurance_fee=q.insurance_fee,
                total_fee=q.total_fee,
                estimated_days=q.estimated_days,
                mode="live" if q.mode == "live" else "sandbox",
            )
        )

    quotes.sort(key=lambda x: x.total_fee)
    return ShippingCalculateOut(
        total_weight_grams=total_weight,
        province=body.province,
        district=body.district,
        quotes=quotes,
    )


# ---------------- T09.4: Tạo vận đơn 1 chạm từ Admin & lưu tracking_no ----------------
async def create_order_shipment(
    db: AsyncSession,
    actor: User,
    order_id: int,
    body: CreateShipmentIn,
    ip: str | None,
) -> ShipmentCreatedOut:
    order = await db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order:
        raise NotFoundError("Không tìm thấy đơn hàng")
    if order.tracking_no:
        raise ConflictError(f"Đơn hàng đã có mã vận đơn: {order.tracking_no}")
    if order.status not in ("confirmed", "paid"):
        raise UnprocessableError(
            "Chỉ có thể tạo vận đơn cho đơn hàng ở trạng thái Đã xác nhận hoặc Đã thanh toán"
        )
    if not order.customer_phone or not order.shipping_address:
        raise UnprocessableError("Đơn hàng thiếu số điện thoại hoặc địa chỉ giao hàng")

    items = list(
        (
            await db.scalars(
                select(OrderItem).where(OrderItem.order_id == order.id).order_by(OrderItem.position)
            )
        ).all()
    )
    if not items:
        raise UnprocessableError("Đơn hàng không có sản phẩm để tạo vận đơn")

    # Tính tổng khối lượng từ product_variants (hoặc dùng weight_grams Admin chỉ định)
    if body.weight_grams is not None:
        total_weight = max(100, body.weight_grams)
    else:
        v_ids = [it.variant_id for it in items if it.variant_id is not None]
        v_map: dict[int, ProductVariant] = {}
        if v_ids:
            vs = (await db.scalars(select(ProductVariant).where(ProductVariant.id.in_(v_ids)))).all()
            v_map = {v.id: v for v in vs}
        total_w = 0
        for it in items:
            unit_w = (v_map[it.variant_id].weight_grams if it.variant_id in v_map else 200) or 200
            total_w += int(Decimal(unit_w) * it.quantity)
        total_weight = max(100, total_w)

    province, district, ward = _parse_address_parts(
        order.shipping_address, body.province, body.district, body.ward
    )
    cod_amount = (
        order.total_amount
        if order.payment_method == "cod" and order.payment_status != "paid"
        else Decimal("0.00")
    )

    items_summary = [
        {
            "name": it.product_name,
            "quantity": int(it.quantity),
            "weight": max(100, total_weight // max(1, len(items))),
        }
        for it in items
    ]
    provider = get_shipping_provider(body.provider)
    req = CreateShipmentRequest(
        order_code=order.order_code,
        receiver_name=order.customer_name,
        receiver_phone=order.customer_phone,
        receiver_address=order.shipping_address,
        receiver_province=province,
        receiver_district=district,
        receiver_ward=ward,
        weight_grams=total_weight,
        order_value=order.total_amount,
        cod_amount=cod_amount,
        items_summary=items_summary,
        note=(body.note or order.note or f"Đơn dược liệu {order.order_code}").strip(),
        ghn_to_district_id=body.ghn_to_district_id,
        ghn_to_ward_code=body.ghn_to_ward_code,
    )

    try:
        created = await provider.create_shipment(req)
    except httpx.HTTPError as exc:
        raise UnprocessableError(f"Lỗi gọi API tạo vận đơn {provider.display_name}: {exc}") from exc

    # Xuất kho trừ tồn nếu đơn chưa trừ tồn (COD / ERP), không trừ trùng nếu đã trừ lúc thanh toán online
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
        for alloc in reserved_allocs:
            lot = lot_map[alloc.lot_id]
            if lot.reserved_quantity < alloc.quantity or lot.quantity_on_hand < alloc.quantity:
                raise ConflictError(f"Lô {lot.lot_code} không đủ tồn giữ chỗ để xuất vận đơn")
            lot.reserved_quantity -= alloc.quantity
            lot.quantity_on_hand -= alloc.quantity
            alloc.status = "issued"
            db.add(
                StockMovement(
                    lot_id=lot.id,
                    movement_type="OUT",
                    quantity=alloc.quantity,
                    balance_after=lot.quantity_on_hand,
                    reference_type="shipment",
                    reference_id=created.tracking_no,
                    note=f"Xuất kho tạo vận đơn {provider.code.upper()} ({created.tracking_no}) cho đơn {order.order_code}",
                    created_by_id=actor.id,
                )
            )

    now = datetime.now(UTC)
    before = {
        "status": order.status,
        "shipping_provider": order.shipping_provider,
        "tracking_no": order.tracking_no,
    }
    initial_event = {
        "status": created.shipping_status,
        "status_label": SHIPPING_STATUS_LABELS.get(created.shipping_status, created.shipping_status),
        "raw_status": created.raw_status,
        "description": f"Đã tạo vận đơn {provider.display_name} ({created.tracking_no})",
        "location": settings.shipping_origin_province,
        "timestamp": now.isoformat(),
        "provider": created.provider,
    }
    order.shipping_provider = created.provider
    order.tracking_no = created.tracking_no
    order.shipping_status = created.shipping_status
    order.shipping_raw_status = created.raw_status
    order.shipping_events = [*(order.shipping_events or []), initial_event]
    order.status = "shipping"
    order.shipped_at = order.shipped_at or now
    await db.flush()

    await write_audit(
        db,
        user_id=actor.id,
        action="create_shipment",
        entity="order",
        entity_id=str(order.id),
        before=before,
        after={
            "status": order.status,
            "shipping_provider": order.shipping_provider,
            "tracking_no": order.tracking_no,
            "shipping_status": order.shipping_status,
            "weight_grams": total_weight,
            "cod_amount": str(cod_amount),
        },
        ip=ip,
    )
    await db.commit()

    return ShipmentCreatedOut(
        order_id=order.id,
        order_code=order.order_code,
        order_status=order.status,
        provider=created.provider,
        provider_name=created.provider_name,
        tracking_no=created.tracking_no,
        shipping_status=created.shipping_status,
        shipping_status_label=SHIPPING_STATUS_LABELS.get(created.shipping_status, created.shipping_status),
        fee=created.fee,
        estimated_delivery=created.estimated_delivery,
        mode="live" if created.mode == "live" else "sandbox",
    )


# ---------------- Tra cứu hành trình vận đơn ----------------
async def track_shipment(
    db: AsyncSession, tracking_no: str, provider_code: str | None = None
) -> TrackingOut:
    code_clean = tracking_no.strip()
    order = await db.scalar(select(Order).where(Order.tracking_no == code_clean))
    resolved_provider = provider_code or (order.shipping_provider if order else None)
    if not resolved_provider:
        raise NotFoundError("Không tìm thấy vận đơn trong hệ thống")

    provider = get_shipping_provider(resolved_provider)
    try:
        live = await provider.track_shipment(code_clean)
    except httpx.HTTPError as exc:
        raise UnprocessableError(f"Lỗi tra cứu vận đơn {provider.display_name}: {exc}") from exc

    stored_events = [
        TrackingEventOut(
            status=str(ev.get("status", "in_transit")),
            status_label=str(
                ev.get("status_label")
                or SHIPPING_STATUS_LABELS.get(str(ev.get("status", "")), str(ev.get("status", "")))
            ),
            raw_status=str(ev.get("raw_status", "")),
            description=str(ev.get("description", "")),
            location=ev.get("location"),
            timestamp=str(ev.get("timestamp", "")),
            provider=str(ev.get("provider", provider.code)),
        )
        for ev in (order.shipping_events or [] if order else [])
    ]

    live_events = [
        TrackingEventOut(
            status=ev.status,
            status_label=SHIPPING_STATUS_LABELS.get(ev.status, ev.status),
            raw_status=ev.raw_status,
            description=ev.description,
            location=ev.location,
            timestamp=ev.timestamp,
            provider=ev.provider,
        )
        for ev in live.events
    ]

    events = live_events if (live.mode == "live" and live_events) else stored_events
    current_status = live.status if live.mode == "live" else (order.shipping_status if order and order.shipping_status else live.status)
    current_raw = live.raw_status if live.mode == "live" else (order.shipping_raw_status if order else live.raw_status)

    return TrackingOut(
        tracking_no=code_clean,
        order_code=order.order_code if order else None,
        provider=provider.code,
        provider_name=provider.display_name,
        status=current_status,
        status_label=SHIPPING_STATUS_LABELS.get(current_status, current_status),
        raw_status=current_raw,
        events=events,
        mode="live" if live.mode == "live" else "sandbox",
    )


async def track_order_by_id(db: AsyncSession, order_id: int) -> TrackingOut:
    order = await db.get(Order, order_id)
    if not order:
        raise NotFoundError("Không tìm thấy đơn hàng")
    if not order.tracking_no or not order.shipping_provider:
        raise UnprocessableError("Đơn hàng chưa có mã vận đơn 3PL")
    return await track_shipment(db, order.tracking_no, order.shipping_provider)


# ---------------- T09.5: Webhook cập nhật trạng thái giao hàng thời gian thực từ 3PL ----------------
async def handle_shipping_webhook(
    db: AsyncSession,
    provider_code: str,
    raw_body: bytes,
    headers: Mapping[str, str],
    payload: dict,
    ip: str | None = None,
) -> ShippingWebhookAckOut:
    provider = get_shipping_provider(provider_code)
    if not provider.verify_webhook(raw_body, headers):
        raise UnauthorizedError(f"Xác thực chữ ký/secret Webhook {provider.display_name} thất bại")

    parsed = provider.parse_webhook(payload)
    order = await db.scalar(
        select(Order).where(Order.tracking_no == parsed.tracking_no).with_for_update()
    )
    if not order:
        raise NotFoundError(f"Không tìm thấy đơn hàng khớp mã vận đơn: {parsed.tracking_no}")
    if order.shipping_provider and order.shipping_provider != provider.code:
        raise UnauthorizedError("Nhà vận chuyển webhook không khớp với vận đơn của đơn hàng")

    now = datetime.now(UTC)
    existing_events = list(order.shipping_events or [])

    # Chống xử lý lặp (idempotent) nếu cùng sự kiện (raw_status + timestamp) đã được ghi nhận
    is_dup = any(
        str(ev.get("raw_status")) == parsed.raw_status
        and str(ev.get("timestamp")) == parsed.event_time
        for ev in existing_events
    )
    if is_dup:
        cur_ship_status = order.shipping_status or parsed.normalized_status
        return ShippingWebhookAckOut(
            ok=True,
            idempotent=True,
            provider=provider.code,
            tracking_no=parsed.tracking_no,
            order_code=order.order_code,
            order_status=order.status,
            shipping_status=cur_ship_status,
            shipping_status_label=SHIPPING_STATUS_LABELS.get(cur_ship_status, cur_ship_status),
            payment_status=order.payment_status,
            updated_at=now,
        )

    # Không cho phép webhook đẩy lùi đơn đã hoàn tất hoặc đã hủy
    if order.status in ("completed", "cancelled"):
        cur_ship_status = order.shipping_status or parsed.normalized_status
        return ShippingWebhookAckOut(
            ok=True,
            idempotent=True,
            provider=provider.code,
            tracking_no=parsed.tracking_no,
            order_code=order.order_code,
            order_status=order.status,
            shipping_status=cur_ship_status,
            shipping_status_label=SHIPPING_STATUS_LABELS.get(cur_ship_status, cur_ship_status),
            payment_status=order.payment_status,
            updated_at=now,
        )

    before = {
        "order_status": order.status,
        "shipping_status": order.shipping_status,
        "payment_status": order.payment_status,
    }

    checkpoint = {
        "status": parsed.normalized_status,
        "status_label": SHIPPING_STATUS_LABELS.get(parsed.normalized_status, parsed.normalized_status),
        "raw_status": parsed.raw_status,
        "description": parsed.description,
        "location": parsed.location,
        "timestamp": parsed.event_time,
        "provider": provider.code,
    }
    order.shipping_status = parsed.normalized_status
    order.shipping_raw_status = parsed.raw_status
    order.shipping_events = [*existing_events, checkpoint]

    # Giao hàng thành công -> tự động hoàn tất đơn (và tự chốt đã thu tiền COD nếu là đơn COD)
    if parsed.normalized_status == "delivered" and order.status == "shipping":
        order.status = "completed"
        order.completed_at = now
        if order.payment_method == "cod" and order.payment_status != "paid":
            order.payment_status = "paid"
            order.paid_at = now
            cod_tx = await db.scalar(
                select(PaymentTransaction)
                .where(
                    PaymentTransaction.order_id == order.id,
                    PaymentTransaction.provider == "cod",
                )
                .order_by(PaymentTransaction.id.desc())
                .limit(1)
            )
            if cod_tx:
                cod_tx.status = "succeeded"
                cod_tx.paid_at = now
        # Tự động tích điểm & nâng hạng thành viên khi 3PL giao hàng thành công (T11.4)
        await award_order_completed_points_in_tx(db, order)

    await db.flush()
    await write_audit(
        db,
        user_id=None,
        action="shipping_webhook_update",
        entity="order",
        entity_id=str(order.id),
        before=before,
        after={
            "order_status": order.status,
            "shipping_status": order.shipping_status,
            "payment_status": order.payment_status,
            "tracking_no": order.tracking_no,
            "provider": provider.code,
        },
        ip=ip,
    )
    await db.commit()

    return ShippingWebhookAckOut(
        ok=True,
        idempotent=False,
        provider=provider.code,
        tracking_no=parsed.tracking_no,
        order_code=order.order_code,
        order_status=order.status,
        shipping_status=order.shipping_status,
        shipping_status_label=SHIPPING_STATUS_LABELS.get(order.shipping_status, order.shipping_status),
        payment_status=order.payment_status,
        updated_at=now,
    )
