from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.base import Base, TimestampMixin


class BatchTraceSync(Base, TimestampMixin):
    """FR-ERP-22: tình trạng gửi hồ sơ một lô sản xuất sang Dự án 3 và NBC-Trace."""

    __tablename__ = "batch_trace_syncs"

    id: Mapped[int] = mapped_column(primary_key=True)
    batch_id: Mapped[int] = mapped_column(
        ForeignKey("production_batches.id", ondelete="CASCADE"), unique=True, index=True
    )
    # lần gần nhất Dự án 3 nhận; sent_hash là dấu vân tay của hồ sơ đã gửi, khác hiện tại = cần gửi lại
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    sent_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=True
    )
    sent_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    simulated: Mapped[bool] = mapped_column(Boolean, default=False)
    last_error: Mapped[str | None] = mapped_column(String(300), nullable=True)
    # do Dự án 3 báo về
    nbc_status: Mapped[str | None] = mapped_column(String(20), nullable=True)
    nbc_receipt_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    nbc_message: Mapped[str | None] = mapped_column(String(300), nullable=True)
    nbc_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
