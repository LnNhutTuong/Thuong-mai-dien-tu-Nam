from pydantic import BaseModel, EmailStr

from app.modules.users.schemas import UserOut


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class MeOut(UserOut):
    permissions: list[str]   # dạng "warehouse:view"
