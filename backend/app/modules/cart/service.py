import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import delete, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import ConflictError, NotFoundError, UnprocessableError
from app.modules.cart.models import CartItem, InventoryReservation
from app.modules.cart.schemas import (
    CartItemAddIn,
    CartItemOut,
    CartItemUpdateIn,
    CartOut,
    CartReserveOut,
    ReservedAllocationOut,
)
from app.modules.ecom_catalog.models import ComboItem, EcomProduct, ProductVariant
from app.modules.inventory.models import InventoryLot
from app.modules.products.models import Product
from app.modules.users.models import User


@dataclass(frozen=True)
class CartOwner:
    customer_id: int | None = None
    session_id: str | None = None

    @property
    def has_owner(self) -> bool:
        return self.customer_id is not None or bool(self.session_id)


def _owner_filter(model, owner: CartOwner):
    if owner.customer_id is not None:
        return model.customer_id == owner.customer_id
    return (model.session_id == owner.session_id) & (model.customer_id.is_(None))


def _utc_now() -> datetime:
    return datetime.now(UTC)


async def _load_cart_out(db: AsyncSession, owner: CartOwner) -> CartOut:
    if not owner.has_owner:
        return CartOut(
            session_id=owner.session_id,
            customer_id=owner.customer_id,
            total_items=0,
            subtotal=Decimal("0"),
            items=[],
        )

    stmt = (
        select(CartItem, ProductVariant, EcomProduct, Product)
        .join(ProductVariant, ProductVariant.id == CartItem.variant_id)
        .join(EcomProduct, EcomProduct.id == ProductVariant.ecom_product_id)
        .join(Product, Product.id == ProductVariant.product_id)
        .where(_owner_filter(CartItem, owner))
        .order_by(CartItem.id.asc())
    )
    rows = (await db.execute(stmt)).all()
    items: list[CartItemOut] = []
    total_items = 0
    subtotal = Decimal("0")
    for ci, v, ep, sku_row in rows:
        line_total = (v.retail_price * ci.quantity).quantize(Decimal("0.01"))
        total_items += ci.quantity
        subtotal += line_total
        items.append(
            CartItemOut(
                id=ci.id,
                variant_id=v.id,
                product_id=v.product_id,
                ecom_product_id=ep.id,
                slug=ep.slug,
                name=ep.name,
                pack_label=v.pack_label,
                sku=sku_row.sku,
                image=(ep.images[0] if ep.images else None),
                is_combo=ep.is_combo,
                unit_price=v.retail_price,
                quantity=ci.quantity,
                line_total=line_total,
            )
        )
    return CartOut(
        session_id=owner.session_id if owner.customer_id is None else None,
        customer_id=owner.customer_id,
        total_items=total_items,
        subtotal=subtotal,
        items=items,
    )


async def get_cart(db: AsyncSession, owner: CartOwner) -> CartOut:
    return await _load_cart_out(db, owner)


async def add_cart_item(db: AsyncSession, owner: CartOwner, body: CartItemAddIn) -> CartOut:
    if not owner.has_owner:
        raise UnprocessableError("Thiếu thông tin phiên giỏ hàng (X-Cart-Session)")

    row = (
        await db.execute(
            select(ProductVariant, EcomProduct)
            .join(EcomProduct, EcomProduct.id == ProductVariant.ecom_product_id)
            .where(ProductVariant.id == body.variant_id)
        )
    ).first()
    if not row:
        raise NotFoundError("Không tìm thấy biến thể sản phẩm")
    variant, ep = row
    if not variant.is_active or not ep.is_published:
        raise UnprocessableError("Sản phẩm hoặc quy cách này hiện tạm ngưng bán")

    existing = await db.scalar(
        select(CartItem).where(_owner_filter(CartItem, owner), CartItem.variant_id == body.variant_id)
    )
    if existing:
        existing.quantity += body.quantity
    else:
        db.add(
            CartItem(
                customer_id=owner.customer_id,
                session_id=None if owner.customer_id is not None else owner.session_id,
                variant_id=body.variant_id,
                quantity=body.quantity,
            )
        )
    await db.commit()
    return await _load_cart_out(db, owner)


async def update_cart_item(
    db: AsyncSession, owner: CartOwner, item_id: int, body: CartItemUpdateIn
) -> CartOut:
    if not owner.has_owner:
        raise UnprocessableError("Thiếu thông tin phiên giỏ hàng (X-Cart-Session)")

    ci = await db.scalar(
        select(CartItem).where(CartItem.id == item_id, _owner_filter(CartItem, owner))
    )
    if not ci:
        raise NotFoundError("Không tìm thấy sản phẩm trong giỏ hàng")

    if body.quantity == 0:
        await db.delete(ci)
    else:
        ci.quantity = body.quantity
    await db.commit()
    return await _load_cart_out(db, owner)


async def delete_cart_item(db: AsyncSession, owner: CartOwner, item_id: int) -> CartOut:
    if not owner.has_owner:
        raise UnprocessableError("Thiếu thông tin phiên giỏ hàng (X-Cart-Session)")

    ci = await db.scalar(
        select(CartItem).where(CartItem.id == item_id, _owner_filter(CartItem, owner))
    )
    if not ci:
        raise NotFoundError("Không tìm thấy sản phẩm trong giỏ hàng")
    await db.delete(ci)
    await db.commit()
    return await _load_cart_out(db, owner)


async def clear_cart(db: AsyncSession, owner: CartOwner) -> CartOut:
    if not owner.has_owner:
        return await _load_cart_out(db, owner)
    await _release_owner_active_reservations(db, owner, _utc_now(), new_status="released")
    await db.execute(delete(CartItem).where(_owner_filter(CartItem, owner)))
    await db.commit()
    return await _load_cart_out(db, owner)


# ---------------- T07.3: Gộp giỏ hàng Guest vào tài khoản User ----------------
async def merge_guest_cart(db: AsyncSession, user: User, session_id: str) -> CartOut:
    sid = session_id.strip()
    if not sid:
        raise UnprocessableError("session_id không được để trống")

    guest_items = (
        await db.scalars(
            select(CartItem)
            .where(CartItem.session_id == sid, CartItem.customer_id.is_(None))
            .order_by(CartItem.id.asc())
        )
    ).all()

    user_items = (
        await db.scalars(select(CartItem).where(CartItem.customer_id == user.id))
    ).all()
    user_by_variant = {ci.variant_id: ci for ci in user_items}

    for gi in guest_items:
        existing = user_by_variant.get(gi.variant_id)
        if existing:
            existing.quantity += gi.quantity
            await db.delete(gi)
        else:
            gi.customer_id = user.id
            gi.session_id = None
            user_by_variant[gi.variant_id] = gi

    # Chuyển luôn các phiếu giữ chỗ đang active của Guest sang tài khoản User
    await db.execute(
        update(InventoryReservation)
        .where(
            InventoryReservation.session_id == sid,
            InventoryReservation.customer_id.is_(None),
            InventoryReservation.status == "active",
        )
        .values(customer_id=user.id, session_id=None)
    )
    await db.commit()
    return await _load_cart_out(db, CartOwner(customer_id=user.id))


# ---------------- T07.5: Giải phóng giữ chỗ tồn kho quá hạn ----------------
async def _release_reservations(
    db: AsyncSession,
    reservations: list[InventoryReservation],
    now: datetime,
    new_status: str,
) -> int:
    if not reservations:
        return 0

    lot_ids = sorted({r.lot_id for r in reservations})
    lots = (
        await db.scalars(
            select(InventoryLot)
            .where(InventoryLot.id.in_(lot_ids))
            .order_by(InventoryLot.id.asc())
            .with_for_update()
        )
    ).all()
    lots_by_id = {lot.id: lot for lot in lots}

    released = 0
    for res in reservations:
        lot = lots_by_id.get(res.lot_id)
        if lot is not None:
            new_reserved = lot.reserved_quantity - res.quantity
            lot.reserved_quantity = new_reserved if new_reserved > 0 else Decimal("0")
        res.status = new_status
        res.released_at = now
        released += 1
    await db.flush()
    return released


async def _release_owner_active_reservations(
    db: AsyncSession, owner: CartOwner, now: datetime, new_status: str = "released"
) -> int:
    active = (
        await db.scalars(
            select(InventoryReservation)
            .where(_owner_filter(InventoryReservation, owner), InventoryReservation.status == "active")
            .order_by(InventoryReservation.lot_id.asc(), InventoryReservation.id.asc())
            .with_for_update()
        )
    ).all()
    return await _release_reservations(db, list(active), now, new_status)


async def _release_expired_in_tx(db: AsyncSession, now: datetime) -> int:
    expired = (
        await db.scalars(
            select(InventoryReservation)
            .where(
                InventoryReservation.status == "active",
                InventoryReservation.expires_at <= now,
            )
            .order_by(InventoryReservation.lot_id.asc(), InventoryReservation.id.asc())
            .with_for_update()
        )
    ).all()
    return await _release_reservations(db, list(expired), now, "expired")


async def release_expired_reservations(db: AsyncSession, now: datetime | None = None) -> int:
    """Giải phóng toàn bộ reserved_quantity của các reservation quá hạn 15 phút (gọi từ Celery task mỗi 1 phút)."""
    ts = now or _utc_now()
    released = await _release_expired_in_tx(db, ts)
    await db.commit()
    return released


# ---------------- T07.4: Khóa giữ chỗ tồn kho 15 phút (FOR UPDATE + tách Combo) ----------------
async def reserve_cart(
    db: AsyncSession,
    owner: CartOwner,
    item_ids: list[int] | None = None,
) -> CartReserveOut:
    if not owner.has_owner:
        raise UnprocessableError("Thiếu thông tin phiên giỏ hàng (X-Cart-Session)")
    if item_ids is not None and len(item_ids) == 0:
        raise UnprocessableError("Vui lòng chọn ít nhất 1 sản phẩm để giữ chỗ")

    now = _utc_now()
    ttl_minutes = settings.cart_reservation_minutes
    expires_at = now + timedelta(minutes=ttl_minutes)
    today = now.date()

    # 1. Giải phóng trước mọi giữ chỗ đã hết hạn và giữ chỗ cũ của chính giỏ hàng này
    await _release_expired_in_tx(db, now)
    await _release_owner_active_reservations(db, owner, now, new_status="released")

    # 2. Đọc các dòng giỏ hàng hiện tại (chỉ lấy các món được tích chọn nếu có item_ids)
    stmt = (
        select(CartItem, ProductVariant, EcomProduct)
        .join(ProductVariant, ProductVariant.id == CartItem.variant_id)
        .join(EcomProduct, EcomProduct.id == ProductVariant.ecom_product_id)
        .where(_owner_filter(CartItem, owner))
        .order_by(CartItem.id.asc())
    )
    if item_ids is not None:
        stmt = stmt.where(CartItem.id.in_(item_ids))
    cart_rows = (await db.execute(stmt)).all()
    if not cart_rows:
        raise UnprocessableError(
            "Không tìm thấy sản phẩm đã chọn trong giỏ hàng"
            if item_ids is not None
            else "Giỏ hàng đang trống, không thể giữ chỗ tồn kho"
        )

    # 3. Tách SKU thành phần cho các sản phẩm Combo (FR-EC-04 & FR-EC-05)
    combo_ep_ids = [ep.id for _, _, ep in cart_rows if ep.is_combo]
    combo_map: dict[int, list[tuple[int, int]]] = {}  # ecom_product_id -> [(component_product_id, qty_per_combo)]
    if combo_ep_ids:
        c_rows = (
            await db.execute(
                select(ComboItem.combo_product_id, ProductVariant.product_id, ComboItem.quantity)
                .join(ProductVariant, ProductVariant.id == ComboItem.component_variant_id)
                .where(ComboItem.combo_product_id.in_(combo_ep_ids))
                .order_by(ComboItem.id.asc())
            )
        ).all()
        for combo_ep_id, comp_pid, comp_qty in c_rows:
            combo_map.setdefault(combo_ep_id, []).append((comp_pid, comp_qty))

    # Danh sách yêu cầu giữ chỗ: (variant_id, product_id, quantity)
    requirements: list[tuple[int, int, Decimal]] = []
    for ci, v, ep in cart_rows:
        if not v.is_active or not ep.is_published:
            raise UnprocessableError(f"Sản phẩm '{ep.name} ({v.pack_label})' hiện tạm ngưng bán")
        if ep.is_combo and combo_map.get(ep.id):
            for comp_pid, comp_qty in combo_map[ep.id]:
                requirements.append((v.id, comp_pid, Decimal(ci.quantity * comp_qty)))
        else:
            requirements.append((v.id, v.product_id, Decimal(ci.quantity)))

    # 4. Sắp xếp product_id tăng dần & khóa toàn bộ lô theo id tăng dần (tránh deadlock)
    product_ids = sorted({pid for _, pid, _ in requirements})
    products_by_id = {
        p.id: p for p in (await db.scalars(select(Product).where(Product.id.in_(product_ids)))).all()
    }

    locked_lots = (
        await db.scalars(
            select(InventoryLot)
            .where(
                InventoryLot.product_id.in_(product_ids),
                InventoryLot.quantity_on_hand > InventoryLot.reserved_quantity,
                or_(InventoryLot.expiry_date.is_(None), InventoryLot.expiry_date >= today),
            )
            .order_by(InventoryLot.id.asc())
            .with_for_update()
        )
    ).all()

    lots_by_product: dict[int, list[InventoryLot]] = {}
    lot_avail: dict[int, Decimal] = {}
    for lot in locked_lots:
        lots_by_product.setdefault(lot.product_id, []).append(lot)
        lot_avail[lot.id] = lot.quantity_on_hand - lot.reserved_quantity

    # Sắp xếp từng SKU theo chuẩn FEFO: HSD gần nhất trước, không HSD sau, nhập trước xuất trước
    for pid, lot_list in lots_by_product.items():
        lot_list.sort(
            key=lambda l: (
                l.expiry_date is None,
                l.expiry_date or date.max,
                l.received_date,
                l.id,
            )
        )

    # 5. Phân bổ FEFO & khóa nguyên tử bằng conditional UPDATE (chống âm tồn trên cả Postgres lẫn SQLite)
    reservation_token = uuid.uuid4().hex
    created: list[tuple[InventoryReservation, InventoryLot, str]] = []

    for variant_id, pid, needed in requirements:
        sku_row = products_by_id.get(pid)
        sku_code = sku_row.sku if sku_row else f"SKU#{pid}"
        sku_name = sku_row.name if sku_row else sku_code
        remaining = needed
        candidate_lots = lots_by_product.get(pid, [])

        for lot in candidate_lots:
            if remaining <= 0:
                break
            avail = lot_avail.get(lot.id, Decimal("0"))
            if avail <= 0:
                continue
            take = min(avail, remaining)

            # UPDATE có điều kiện kiểm tra lại tồn khả dụng ngay tại DB để ngăn race condition tuyệt đối
            upd = await db.execute(
                update(InventoryLot)
                .where(
                    InventoryLot.id == lot.id,
                    (InventoryLot.quantity_on_hand - InventoryLot.reserved_quantity) >= take,
                )
                .values(reserved_quantity=InventoryLot.reserved_quantity + take)
            )
            if upd.rowcount != 1:
                await db.rollback()
                raise ConflictError(
                    f"Sản phẩm {sku_code} ({sku_name}) vừa được khách khác giữ chỗ, không đủ tồn kho khả dụng"
                )

            lot_avail[lot.id] = avail - take
            res_row = InventoryReservation(
                reservation_token=reservation_token,
                customer_id=owner.customer_id,
                session_id=None if owner.customer_id is not None else owner.session_id,
                variant_id=variant_id,
                product_id=pid,
                lot_id=lot.id,
                quantity=take,
                status="active",
                expires_at=expires_at,
            )
            db.add(res_row)
            created.append((res_row, lot, sku_code))
            remaining -= take

        if remaining > 0:
            await db.rollback()
            raise ConflictError(
                f"Không đủ tồn kho khả dụng cho {sku_code} ({sku_name}): thiếu {remaining.normalize()} đơn vị"
            )

    await db.flush()
    allocations = [
        ReservedAllocationOut(
            id=res_row.id,
            variant_id=res_row.variant_id,
            product_id=res_row.product_id,
            sku=sku_code,
            lot_id=lot.id,
            lot_code=lot.lot_code,
            quantity=res_row.quantity,
            expires_at=expires_at,
        )
        for res_row, lot, sku_code in created
    ]
    await db.commit()
    return CartReserveOut(
        reservation_token=reservation_token,
        expires_at=expires_at,
        ttl_seconds=ttl_minutes * 60,
        allocations=allocations,
    )
