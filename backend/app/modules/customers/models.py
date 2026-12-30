from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.base import Base, TimestampMixin

# 4 hạng thành viên chuẩn SRS (FR-EC-09 / T11.4)
LOYALTY_TIERS: tuple[tuple[str, str, int, int], ...] = (
    # (code, label, min_lifetime_points, discount_percent)
    ("dong", "Hạng Đồng", 0, 0),
    ("bac", "Hạng Bạc", 500, 3),
    ("vang", "Hạng Vàng", 2000, 5),
    ("kim_cuong", "Hạng Kim cương", 5000, 8),
)

LOYALTY_TIER_MAP: dict[str, tuple[str, int, int]] = {
    code: (label, min_pts, disc) for code, label, min_pts, disc in LOYALTY_TIERS
}


def compute_loyalty_tier(lifetime_points: int) -> str:
    tier = "dong"
    for code, _label, min_pts, _disc in LOYALTY_TIERS:
        if lifetime_points >= min_pts:
            tier = code
    return tier


class Customer(Base, TimestampMixin):
    """Tài khoản Khách hàng mua sắm trên Storefront (tách biệt với bảng users nhân viên ERP)."""

    __tablename__ = "customers"
    __table_args__ = (
        UniqueConstraint("oauth_provider", "oauth_sub", name="uq_customers_oauth_provider_sub"),
        CheckConstraint("loyalty_points >= 0", name="ck_customers_loyalty_points_nonneg"),
        CheckConstraint("lifetime_points >= 0", name="ck_customers_lifetime_points_nonneg"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    phone: Mapped[str | None] = mapped_column(String(20), unique=True, nullable=True, index=True)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True, index=True)
    full_name: Mapped[str] = mapped_column(String(255), default="", server_default="")
    avatar_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    oauth_provider: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)
    oauth_sub: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    loyalty_points: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    lifetime_points: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    loyalty_tier: Mapped[str] = mapped_column(
        String(20), default="dong", server_default="dong", index=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CustomerAddress(Base, TimestampMixin):
    """Sổ địa chỉ nhận hàng của khách hàng (chuẩn hành chính 2 cấp mới 34 Tỉnh/Thành)."""

    __tablename__ = "customer_addresses"

    id: Mapped[int] = mapped_column(primary_key=True)
    customer_id: Mapped[int] = mapped_column(
        ForeignKey("customers.id", ondelete="CASCADE"), index=True
    )
    label: Mapped[str] = mapped_column(String(50), default="Nhà riêng", server_default="Nhà riêng")
    recipient_name: Mapped[str] = mapped_column(String(255))
    phone: Mapped[str] = mapped_column(String(30))
    province: Mapped[str] = mapped_column(String(120))
    ward: Mapped[str] = mapped_column(String(120))
    street_address: Mapped[str] = mapped_column(String(500))
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")


class LoyaltyTransaction(Base):
    """Sổ cái giao dịch tích điểm / đổi điểm thành viên (idempotent theo reference_type + reference_id)."""

    __tablename__ = "loyalty_transactions"
    __table_args__ = (
        UniqueConstraint("reference_type", "reference_id", name="uq_loyalty_tx_reference"),
        CheckConstraint("points <> 0", name="ck_loyalty_tx_points_nonzero"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    customer_id: Mapped[int] = mapped_column(
        ForeignKey("customers.id", ondelete="CASCADE"), index=True
    )
    points: Mapped[int] = mapped_column(Integer)
    balance_after: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(String(255))
    reference_type: Mapped[str] = mapped_column(String(30), index=True)
    reference_id: Mapped[str | None] = mapped_column(String(100), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
