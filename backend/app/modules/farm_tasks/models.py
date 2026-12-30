from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Index, Integer, String, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.base import Base
from app.modules.hr.models import Employee

# Phiếu còn mở: cùng một cảnh báo chỉ được có một phiếu như vậy
_ACTIVE = text("status IN ('open', 'in_progress')")


class FarmTask(Base):
    """Phiếu việc sinh từ cảnh báo IoT hoặc camera AI, giao cho KTV đang trực (FR-ERP-17)."""

    __tablename__ = "farm_tasks"
    __table_args__ = (
        Index("uq_farm_tasks_active_alert", "dedupe_key", unique=True,
              postgresql_where=_ACTIVE, sqlite_where=_ACTIVE),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(20), unique=True)
    source: Mapped[str] = mapped_column(String(20))   # thingsboard | camera_ai | simulated
    alert_type: Mapped[str] = mapped_column(String(30))
    severity: Mapped[str] = mapped_column(String(10))   # urgent | normal
    location: Mapped[str] = mapped_column(String(100), default="", server_default="")
    value: Mapped[float | None] = mapped_column(Float, nullable=True)
    unit: Mapped[str | None] = mapped_column(String(20), nullable=True)
    message: Mapped[str | None] = mapped_column(String(500), nullable=True)
    iot_alert_ref: Mapped[str | None] = mapped_column(String(100), nullable=True)   # mã cảnh báo bên gửi
    dedupe_key: Mapped[str] = mapped_column(String(160))
    status: Mapped[str] = mapped_column(String(12), default="open", index=True)
    assignee_id: Mapped[int | None] = mapped_column(
        ForeignKey("employees.id", ondelete="SET NULL"), nullable=True, index=True
    )
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    closed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    result_note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    occurrences: Mapped[int] = mapped_column(Integer, default=1, server_default="1")
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    assignee: Mapped[Employee | None] = relationship(lazy="joined")
