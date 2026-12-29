from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, field_validator


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    role: str          # role code, ví dụ "farm_manager"
    role_name: str     # tên hiển thị, ví dụ "Quản lý Trại"
    is_active: bool


class UserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    role_code: str


class AccountOut(UserOut):
    # chỉ Super Admin nhận được; người khác xem danh sách thì là null
    mfa_enabled: bool | None = None
    last_login: datetime | None = None


class UserUpdate(BaseModel):
    """Trường nào không gửi thì giữ nguyên."""

    full_name: str | None = Field(default=None, max_length=255)
    role_code: str | None = None
    is_active: bool | None = None

    @field_validator("full_name")
    @classmethod
    def name_not_blank(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Họ tên không được để trống")
        return value


class PasswordReset(BaseModel):
    password: str = Field(min_length=8, max_length=128)


class CodeLabel(BaseModel):
    code: str
    label: str


class RoleOut(BaseModel):
    code: str
    name: str
    editable: bool
    user_count: int
    permissions: list[str]


class RoleMatrixOut(BaseModel):
    modules: list[CodeLabel]
    actions: list[CodeLabel]
    roles: list[RoleOut]


class RolePermissionsIn(BaseModel):
    permissions: list[str] = Field(max_length=200)
