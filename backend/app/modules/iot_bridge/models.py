from datetime import datetime
from typing import Any

from sqlalchemy import JSON, DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.base import Base, TimestampMixin


class IotBatchSnapshot(Base, TimestampMixin):
    """Ảnh chụp (snapshot) telemetry ThingsBoard của 1 chặng thuộc 1 Lô sản xuất.

    Chỉ lưu khi chặng đã KẾT THÚC (có cửa sổ thời gian cố định) để dữ liệu bất biến;
    `sha256` băm payload chuẩn hóa -> dùng làm dấu vân tay truy xuất nguồn gốc (FR-EC-03).
    """

    __tablename__ = "iot_batch_snapshots"
    __table_args__ = (UniqueConstraint("batch_code", "stage"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    production_batch_id: Mapped[int] = mapped_column(
        ForeignKey("production_batches.id", ondelete="CASCADE"), index=True
    )
    batch_code: Mapped[str] = mapped_column(String(30), index=True)
    stage: Mapped[str] = mapped_column(String(30))  # uom_soi | ra_qua_the | hap_pt100 | say_lanh
    payload: Mapped[dict[str, Any]] = mapped_column(JSON)
    sha256: Mapped[str] = mapped_column(String(64))
    source: Mapped[str] = mapped_column(String(20), default="thingsboard")
    window_start: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    window_end: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    captured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
