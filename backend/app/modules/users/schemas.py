from pydantic import BaseModel, EmailStr, Field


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
