"""Hàm tích điểm & tự động nâng hạng thành viên dùng chung trong giao dịch DB (không circular import)."""
from decimal import Decimal
import re

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.customers.models import (
    Customer,
    LoyaltyTransaction,
    compute_loyalty_tier,
)
from app.modules.orders.models import Order

POINTS_PER_VND = Decimal("10000")  # 1 điểm cho mỗi 10.000 đ giá trị đơn hoàn tất
QR_SCAN_BONUS_POINTS = 50  # +50 điểm thưởng khi xác thực quét QR chính hãng (Dự án 3)


def normalize_vn_phone(raw: str | None) -> str | None:
    if not raw:
        return None
    digits = re.sub(r"[^0-9]", "", raw.strip())
    if digits.startswith("84") and len(digits) in (10, 11):
        digits = "0" + digits[2:]
    return digits or None


async def award_points_in_tx(
    db: AsyncSession,
    *,
    customer: Customer,
    points: int,
    reason: str,
    reference_type: str,
    reference_id: str | None = None,
) -> tuple[LoyaltyTransaction | None, bool]:
    """
    Cộng điểm idempotent trong transaction hiện tại.
    Trả về (tx, already_awarded). Nếu reference_type + reference_id đã tồn tại -> không cộng trùng.
    """
    if points <= 0:
        return None, False

    if reference_id is not None:
        existing = await db.scalar(
            select(LoyaltyTransaction).where(
                LoyaltyTransaction.reference_type == reference_type,
                LoyaltyTransaction.reference_id == reference_id,
            )
        )
        if existing is not None:
            return existing, True

    locked = await db.scalar(
        select(Customer).where(Customer.id == customer.id).with_for_update()
    )
    if locked is None:
        return None, False

    locked.loyalty_points += points
    locked.lifetime_points += points
    locked.loyalty_tier = compute_loyalty_tier(locked.lifetime_points)

    tx = LoyaltyTransaction(
        customer_id=locked.id,
        points=points,
        balance_after=locked.loyalty_points,
        reason=reason,
        reference_type=reference_type,
        reference_id=reference_id,
    )
    db.add(tx)
    await db.flush()
    return tx, False


async def award_order_completed_points_in_tx(db: AsyncSession, order: Order) -> LoyaltyTransaction | None:
    """Tự động tích điểm cho khách hàng khi đơn hàng chuyển sang trạng thái 'completed'."""
    customer: Customer | None = None
    if order.ecom_customer_id is not None:
        customer = await db.get(Customer, order.ecom_customer_id)
    if customer is None and order.customer_phone:
        norm_phone = normalize_vn_phone(order.customer_phone)
        if norm_phone:
            customer = await db.scalar(select(Customer).where(Customer.phone == norm_phone))
            if customer is not None:
                order.ecom_customer_id = customer.id

    if customer is None:
        return None

    pts = max(1, int(order.total_amount // POINTS_PER_VND))
    tx, _dup = await award_points_in_tx(
        db,
        customer=customer,
        points=pts,
        reason=f"Tích điểm hoàn tất đơn hàng {order.order_code}",
        reference_type="order",
        reference_id=order.order_code,
    )
    return tx
