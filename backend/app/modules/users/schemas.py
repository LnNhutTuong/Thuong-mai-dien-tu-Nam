from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    role: str          # role code, ví dụ "farm_manager"
    role_name: str     # tên hiển thị, ví dụ "Quản lý Trại"
    is_active: bool


class UserCreate(BaseModel):
    email: EmailStr
    # chỉ nhập khi tài khoản không gắn hồ sơ nhân viên
    full_name: str | None = Field(default=None, max_length=255)
    employee_id: int | None = Field(default=None, gt=0)
    password: str = Field(min_length=8, max_length=128)
    role_code: str

    @model_validator(mode="after")
    def name_has_one_source(self):
        self.full_name = (self.full_name or "").strip() or None
        if self.employee_id is None and self.full_name is None:
            raise ValueError("Chọn nhân viên, hoặc nhập họ tên nếu tài khoản không thuộc nhân viên nào")
        return self


class AccountOut(UserOut):
    employee_id: int | None = None
    employee_code: str | None = None
    # chỉ Super Admin nhận được; người khác xem danh sách thì là null
    mfa_enabled: bool | None = None
    last_login: datetime | None = None


class UserUpdate(BaseModel):
    """Trường nào không gửi thì giữ nguyên."""

    full_name: str | None = Field(default=None, max_length=255)
    # gửi null để gỡ khỏi hồ sơ nhân viên; không gửi thì giữ nguyên
    employee_id: int | None = Field(default=None, gt=0)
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


class EmployeeOption(BaseModel):
    id: int
    code: str
    full_name: str
    email: str | None
    position: str
    user_id: int | None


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
