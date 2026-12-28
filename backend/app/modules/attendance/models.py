from datetime import date, datetime

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    false,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.base import Base, TimestampMixin
from app.modules.hr.models import Employee

_OPEN = text("check_out_at IS NULL AND NOT missing_checkout")


class AttendanceSetting(Base, TimestampMixin):
    """Điểm chấm công ở cửa phòng sơ chế và giờ ca. Chỉ có một dòng (id = 1)."""

    __tablename__ = "attendance_settings"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    qr_token: Mapped[str] = mapped_column(String(64))   # nằm trong mã QR, đổi mã thì tem cũ hết dùng
    public_url: Mapped[str | None] = mapped_column(String(255), nullable=True)   # địa chỉ web in vào QR
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    radius_m: Mapped[int] = mapped_column(Integer)
    wifi_networks: Mapped[str] = mapped_column(String(500))   # IP/dải IP của Wi-Fi trại
    shift_times: Mapped[dict] = mapped_column(JSON)   # {"morning": ["06:00", "14:00"], ...}


class ShiftAssignment(Base):
    """Một nhân viên trong một ca của một ngày (FR-ERP-16)."""

    __tablename__ = "shift_assignments"
    __table_args__ = (
        UniqueConstraint("employee_id", "work_date", "shift_code", name="uq_shift_assignment"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id", ondelete="CASCADE"), index=True)
    work_date: Mapped[date] = mapped_column(Date, index=True)   # ngày bắt đầu ca (giờ Việt Nam)
    shift_code: Mapped[str] = mapped_column(String(10))
    # Chốt giờ lúc xếp lịch: đổi giờ ca về sau không làm sai công cũ
    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    end_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    employee: Mapped[Employee] = relationship(lazy="joined")


class AttendanceRecord(Base):
    """Một lần vào - ra. Không lưu tọa độ, chỉ lưu cách xác thực và khoảng cách."""

    __tablename__ = "attendance_records"
    __table_args__ = (
        # Mỗi người chỉ có một lần chấm vào đang mở
        Index("uq_attendance_open", "employee_id", unique=True, postgresql_where=_OPEN, sqlite_where=_OPEN),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id", ondelete="RESTRICT"), index=True)
    assignment_id: Mapped[int | None] = mapped_column(
        ForeignKey("shift_assignments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    work_date: Mapped[date] = mapped_column(Date, index=True)
    check_in_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    check_out_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    check_in_method: Mapped[str] = mapped_column(String(10))   # gps | wifi | manual
    check_in_distance_m: Mapped[int | None] = mapped_column(Integer, nullable=True)
    check_out_method: Mapped[str | None] = mapped_column(String(10), nullable=True)
    check_out_distance_m: Mapped[int | None] = mapped_column(Integer, nullable=True)
    late_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    early_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Quên chấm ra: quá 16 giờ rồi chấm vào ca mới
    missing_checkout: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)   # lý do quản lý sửa/nhập tay
    adjusted_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    adjusted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    employee: Mapped[Employee] = relationship(lazy="joined")
    assignment: Mapped[ShiftAssignment | None] = relationship(lazy="joined")
