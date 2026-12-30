from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    String,
    UniqueConstraint,
    column,
    func,
    select,
    table,
)
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

from app.core.base import Base, TimestampMixin

# chỉ khai báo hai cột cần đọc, để module tài khoản không phải import module nhân sự
_employees = table("employees", column("user_id"), column("full_name"))


class Role(Base):
    __tablename__ = "roles"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(50), unique=True)
    name: Mapped[str] = mapped_column(String(100))


class RolePermission(Base):
    """Quyền cấu hình được trong DB: (vai trò, module, hành động)."""

    __tablename__ = "role_permissions"
    __table_args__ = (UniqueConstraint("role_id", "module", "action"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    role_id: Mapped[int] = mapped_column(ForeignKey("roles.id", ondelete="CASCADE"))
    module: Mapped[str] = mapped_column(String(30))
    action: Mapped[str] = mapped_column(String(30))


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    # tên riêng của tài khoản, chỉ dùng khi tài khoản không gắn hồ sơ nhân viên
    account_name: Mapped[str] = mapped_column("full_name", String(255))
    password_hash: Mapped[str] = mapped_column(String(255))
    role_id: Mapped[int] = mapped_column(ForeignKey("roles.id"))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    mfa_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    mfa_secret: Mapped[str | None] = mapped_column(String(64), nullable=True)  # TOTP: làm ở tuần sau
    last_login: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Token cấp trước mốc này không dùng được nữa (đặt lại mật khẩu, khóa tài khoản)
    sessions_revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    role: Mapped[Role] = relationship(lazy="joined")
    # Tên hiển thị là thuộc tính dẫn xuất: hồ sơ nhân viên là nguồn duy nhất, không chép sang đây
    full_name: Mapped[str] = column_property(
        func.coalesce(
            select(_employees.c.full_name)
            .where(_employees.c.user_id == id)
            .correlate_except(_employees)
            .scalar_subquery(),
            account_name,
        )
    )
