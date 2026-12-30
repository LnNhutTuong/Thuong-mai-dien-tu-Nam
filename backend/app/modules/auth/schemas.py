from pydantic import BaseModel, EmailStr, Field

from app.modules.users.schemas import UserOut


class LoginIn(BaseModel):
    email: EmailStr = Field(max_length=254)
    password: str = Field(max_length=256)


class TokenOut(BaseModel):
    access_token: str | None = None
    token_type: str = "bearer"
    mfa_required: bool = False
    mfa_token: str | None = None


class MfaLoginIn(BaseModel):
    mfa_token: str = Field(min_length=1)
    code: str = Field(min_length=6, max_length=10)


class MfaSetupOut(BaseModel):
    secret: str
    otpauth_uri: str


class MfaCodeIn(BaseModel):
    code: str = Field(min_length=6, max_length=10)


class MfaDisableIn(BaseModel):
    password: str = Field(min_length=1)
    code: str = Field(min_length=6, max_length=10)


class MeOut(UserOut):
    mfa_enabled: bool = False
    mfa_setup_required: bool = False
    permissions: list[str]   # dạng "warehouse:view"
