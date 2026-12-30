from datetime import datetime
from decimal import Decimal

from sqlalchemy import JSON, DateTime, ForeignKey, Integer, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.base import Base, TimestampMixin

ORDER_STATUS_LABELS: dict[str, str] = {
    "pending": "Mới tạo",
    "paid": "Đã thanh toán",
    "confirmed": "Đã xác nhận (Giữ chỗ)",
    "shipping": "Đang giao (Đã xuất kho)",
    "completed": "Hoàn thành",
    "cancelled": "Đã hủy",
}

SHIPPING_STATUS_LABELS: dict[str, str] = {
    "ready_to_pick": "Chờ lấy hàng",
    "picked": "Đã lấy hàng",
    "in_transit": "Đang trung chuyển",
    "out_for_delivery": "Đang giao tới khách",
    "delivered": "Giao hàng thành công",
    "delivery_failed": "Giao thất bại",
    "returned": "Đang hoàn / Đã hoàn hàng",
    "cancelled": "Đã hủy vận đơn",
}

ORDER_TYPE_LABELS: dict[str, str] = {
    "b2c": "B2C (Lẻ)",
    "b2b": "B2B (Sỉ)",
}

PAYMENT_METHOD_LABELS: dict[str, str] = {
    "vietqr": "Chuyển khoản VietQR",
    "vnpay": "Cổng VNPay",
    "momo": "Ví MoMo",
    "cod": "Thanh toán khi nhận hàng (COD)",
}

PAYMENT_STATUS_LABELS: dict[str, str] = {
    "unpaid": "Chưa thanh toán",
    "paid": "Đã thanh toán",
    "failed": "Thanh toán thất bại",
    "refunded": "Đã hoàn tiền",
}


class Order(Base, TimestampMixin):
    """Đơn hàng bán B2C/B2B dùng chung ERP (FR-ERP-01) và Storefront TMĐT (FR-EC-07)."""

    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_code: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    order_type: Mapped[str] = mapped_column(String(10), default="b2c")
    channel: Mapped[str] = mapped_column(
        String(20), default="b2c", server_default="b2c", index=True
    )
    source: Mapped[str] = mapped_column(
        String(20), default="erp", server_default="erp", index=True
    )
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)
    session_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    customer_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    ecom_customer_id: Mapped[int | None] = mapped_column(
        ForeignKey("customers.id", ondelete="SET NULL"), nullable=True, index=True
    )
    customer_name: Mapped[str] = mapped_column(String(255))
    customer_phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    customer_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    shipping_address: Mapped[str | None] = mapped_column(String(500), nullable=True)
    subtotal_amount: Mapped[Decimal] = mapped_column(
        Numeric(18, 2), default=Decimal("0"), server_default="0"
    )
    shipping_fee: Mapped[Decimal] = mapped_column(
        Numeric(18, 2), default=Decimal("0"), server_default="0"
    )
    discount_amount: Mapped[Decimal] = mapped_column(
        Numeric(18, 2), default=Decimal("0"), server_default="0"
    )
    total_amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=Decimal("0"))
    payment_method: Mapped[str] = mapped_column(
        String(20), default="cod", server_default="cod", index=True
    )
    payment_status: Mapped[str] = mapped_column(
        String(20), default="unpaid", server_default="unpaid", index=True
    )
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reservation_token: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    shipping_provider: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)
    tracking_no: Mapped[str | None] = mapped_column(String(80), nullable=True, unique=True, index=True)
    shipping_status: Mapped[str | None] = mapped_column(String(30), nullable=True, index=True)
    shipping_raw_status: Mapped[str | None] = mapped_column(String(80), nullable=True)
    shipping_events: Mapped[list | None] = mapped_column(JSON, nullable=True)
    note: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    created_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    confirmed_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=True
    )
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    shipped_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class OrderItem(Base, TimestampMixin):
    """Dòng hàng hóa trong đơn hàng (hỗ trợ cả SKU đơn lẻ, biến thể TMĐT và gắn batch_id FEFO)."""

    __tablename__ = "order_items"
    __table_args__ = (
        UniqueConstraint("order_id", "position"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(
        ForeignKey("orders.id", ondelete="CASCADE"), index=True
    )
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), index=True
    )
    variant_id: Mapped[int | None] = mapped_column(
        ForeignKey("product_variants.id", ondelete="SET NULL"), nullable=True, index=True
    )
    batch_id: Mapped[int | None] = mapped_column(
        ForeignKey("production_batches.id", ondelete="SET NULL"), nullable=True, index=True
    )
    batch_code: Mapped[str | None] = mapped_column(String(40), nullable=True)
    sku: Mapped[str] = mapped_column(String(50))
    product_name: Mapped[str] = mapped_column(String(255))
    unit: Mapped[str] = mapped_column(String(50))
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 6))
    unit_price: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    line_total: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=Decimal("0"))
    position: Mapped[int] = mapped_column(Integer)


class OrderLotAllocation(Base, TimestampMixin):
    """Phân bổ lô kho FEFO cho từng dòng đơn hàng (giữ chỗ -> xuất kho / hoàn kho)."""

    __tablename__ = "order_lot_allocations"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(
        ForeignKey("orders.id", ondelete="CASCADE"), index=True
    )
    order_item_id: Mapped[int] = mapped_column(
        ForeignKey("order_items.id", ondelete="CASCADE"), index=True
    )
    lot_id: Mapped[int] = mapped_column(
        ForeignKey("inventory_lots.id", ondelete="RESTRICT"), index=True
    )
    batch_id: Mapped[int | None] = mapped_column(
        ForeignKey("production_batches.id", ondelete="SET NULL"), nullable=True, index=True
    )
    lot_code: Mapped[str] = mapped_column(String(60))
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 6))
    status: Mapped[str] = mapped_column(String(20), default="reserved", index=True)
    # FR-ERP-10: thủ kho đã quét mã hộp/thùng của đúng lô này (None = chưa quét)
    scanned_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    scanned_code: Mapped[str | None] = mapped_column(String(200), nullable=True)


class OrderIssueNote(Base, TimestampMixin):
    """FR-ERP-10: phiếu xuất kho đã lập cho đơn (mỗi đơn một phiếu, lập lại khi lô thay đổi)."""

    __tablename__ = "order_issue_notes"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(
        ForeignKey("orders.id", ondelete="CASCADE"), unique=True, index=True
    )
    signature: Mapped[str] = mapped_column(String(64))
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    issued_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
