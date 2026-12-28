from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.base import Base, TimestampMixin
from app.modules.users.models import User


class Employee(Base, TimestampMixin):
    """Hồ sơ nhân sự (FR-ERP-15). Tách khỏi tài khoản: thực tập sinh, nhân công có thể không đăng nhập."""

    __tablename__ = "employees"

    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(255))
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    position: Mapped[str] = mapped_column(String(30), index=True)
    specialty: Mapped[str | None] = mapped_column(String(255), nullable=True)
    start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)   # ngày nghỉ việc
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, unique=True
    )

    user: Mapped[User | None] = relationship(lazy="joined")
    certificates: Mapped[list["EmployeeCertificate"]] = relationship(
        lazy="selectin",
        cascade="all, delete-orphan",
        order_by="(EmployeeCertificate.issued_date.desc(), EmployeeCertificate.id.desc())",
    )


class EmployeeCertificate(Base):
    """Chứng chỉ tập huấn của một nhân viên."""

    __tablename__ = "employee_certificates"

    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(
        ForeignKey("employees.id", ondelete="CASCADE"), index=True
    )
    cert_type: Mapped[str] = mapped_column(String(20))
    name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    certificate_no: Mapped[str | None] = mapped_column(String(100), nullable=True)
    issuer: Mapped[str | None] = mapped_column(String(255), nullable=True)
    issued_date: Mapped[date] = mapped_column(Date)
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)   # None = không thời hạn
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
