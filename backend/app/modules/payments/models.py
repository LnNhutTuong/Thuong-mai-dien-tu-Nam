from datetime import datetime
from decimal import Decimal

from sqlalchemy import JSON, CheckConstraint, DateTime, ForeignKey, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.base import Base, TimestampMixin


class PaymentTransaction(Base, TimestampMixin):
    """Lịch sử giao dịch thanh toán đơn hàng đa kênh (VietQR, VNPay, MoMo, COD)."""

    __tablename__ = "payment_transactions"
    __table_args__ = (
        UniqueConstraint("provider", "provider_txn_id", name="uq_payment_tx_provider_txn_id"),
        CheckConstraint("amount >= 0", name="ck_payment_tx_amount_nonneg"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(
        ForeignKey("orders.id", ondelete="CASCADE"), index=True
    )
    transaction_code: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    provider: Mapped[str] = mapped_column(String(20), index=True)
    provider_txn_id: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2))
    currency: Mapped[str] = mapped_column(String(10), default="VND", server_default="VND")
    status: Mapped[str] = mapped_column(
        String(20), default="pending", server_default="pending", index=True
    )
    transfer_content: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    qr_payload: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    qr_image_url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    payment_url: Mapped[str | None] = mapped_column(String(2000), nullable=True)
    raw_callback: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
