from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.base import Base, TimestampMixin


class CartItem(Base, TimestampMixin):
    """Dòng sản phẩm trong giỏ hàng (FR-EC-05): hỗ trợ cả Guest (session_id) lẫn User (customer_id)."""

    __tablename__ = "cart_items"
    __table_args__ = (
        CheckConstraint("(session_id IS NOT NULL) OR (customer_id IS NOT NULL)", name="ck_cart_items_owner"),
        CheckConstraint("quantity > 0", name="ck_cart_items_quantity_pos"),
        UniqueConstraint("session_id", "variant_id", name="uq_cart_items_session_variant"),
        UniqueConstraint("customer_id", "variant_id", name="uq_cart_items_customer_variant"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    customer_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    variant_id: Mapped[int] = mapped_column(
        ForeignKey("product_variants.id", ondelete="CASCADE"), index=True
    )
    quantity: Mapped[int] = mapped_column(Integer)


class InventoryReservation(Base, TimestampMixin):
    """Phiếu giữ chỗ tồn kho 15 phút (FR-EC-05): khóa reserved_quantity trên từng lô FEFO.

    Với sản phẩm Combo, hệ thống tách thành nhiều dòng tương ứng từng SKU thành phần.
    """

    __tablename__ = "inventory_reservations"
    __table_args__ = (CheckConstraint("quantity > 0", name="ck_inv_res_quantity_pos"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    reservation_token: Mapped[str] = mapped_column(String(64), index=True)
    session_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    customer_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    variant_id: Mapped[int] = mapped_column(
        ForeignKey("product_variants.id", ondelete="CASCADE"), index=True
    )
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), index=True
    )
    lot_id: Mapped[int] = mapped_column(
        ForeignKey("inventory_lots.id", ondelete="RESTRICT"), index=True
    )
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 6))
    status: Mapped[str] = mapped_column(String(20), default="active", index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    released_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
