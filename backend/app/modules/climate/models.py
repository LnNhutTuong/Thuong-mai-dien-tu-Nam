from datetime import datetime

from sqlalchemy import JSON, DateTime, ForeignKey, Numeric, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.base import Base


class StageClimateTarget(Base):
    """Ngưỡng đã chỉnh của một chặng. Chặng chưa chỉnh thì dùng ngưỡng mặc định trong service."""

    __tablename__ = "stage_climate_targets"

    stage: Mapped[str] = mapped_column(String(30), primary_key=True)
    values: Mapped[dict] = mapped_column(JSON)
    updated_by_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class ClimateSync(Base):
    """Nhật ký mỗi lần đẩy ngưỡng của một lô xuống ThingsBoard."""

    __tablename__ = "batch_climate_syncs"

    id: Mapped[int] = mapped_column(primary_key=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("production_batches.id", ondelete="CASCADE"), index=True)
    stage: Mapped[str] = mapped_column(String(30))
    values: Mapped[dict] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(20))  # simulated / sent / failed
    error: Mapped[str | None] = mapped_column(String(300), nullable=True)
    created_by_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
