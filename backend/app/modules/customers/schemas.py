from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class OtpRequestIn(BaseModel):
    phone: str = Field(min_length=9, max_length=20)


class OtpRequestOut(BaseModel):
    sent: bool = True
    phone: str
    expires_in_seconds: int
    dev_otp: str | None = None
    message: str


class OtpVerifyIn(BaseModel):
    phone: str = Field(min_length=9, max_length=20)
    otp: str = Field(min_length=6, max_length=6)
    full_name: str | None = Field(default=None, max_length=255)


class OAuthLoginIn(BaseModel):
    """Đăng nhập / Đăng ký qua Google hoặc Zalo OAuth."""

    access_token: str | None = Field(default=None, max_length=2000)
    id_token: str | None = Field(default=None, max_length=4000)
    oauth_sub: str | None = Field(default=None, max_length=128)
    email: str | None = Field(default=None, max_length=255)
    full_name: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=20)
    avatar_url: str | None = Field(default=None, max_length=500)


class CustomerProfileUpdateIn(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=20)
    avatar_url: str | None = Field(default=None, max_length=500)


class LoyaltyTierInfoOut(BaseModel):
    tier: str
    tier_label: str
    discount_percent: int
    loyalty_points: int
    lifetime_points: int
    next_tier: str | None = None
    next_tier_label: str | None = None
    points_to_next_tier: int = 0


class CustomerProfileOut(BaseModel):
    id: int
    phone: str | None = None
    email: str | None = None
    full_name: str
    avatar_url: str | None = None
    oauth_provider: str | None = None
    loyalty_points: int
    lifetime_points: int
    loyalty_tier: str
    loyalty_tier_label: str
    discount_percent: int
    next_tier: str | None = None
    next_tier_label: str | None = None
    points_to_next_tier: int = 0
    last_login_at: datetime | None = None
    created_at: datetime


class CustomerAuthOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    is_new_customer: bool = False
    customer: CustomerProfileOut


class CustomerAddressIn(BaseModel):
    label: str = Field(default="Nhà riêng", min_length=1, max_length=50)
    recipient_name: str = Field(min_length=1, max_length=255)
    phone: str = Field(min_length=9, max_length=30)
    province: str = Field(min_length=2, max_length=120)
    ward: str = Field(min_length=2, max_length=120)
    street_address: str = Field(min_length=3, max_length=500)
    is_default: bool = False

    @field_validator("label", "recipient_name", "phone", "province", "ward", "street_address")
    @classmethod
    def not_blank(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Trường thông tin địa chỉ không được để trống")
        return s


class CustomerAddressUpdateIn(BaseModel):
    label: str | None = Field(default=None, min_length=1, max_length=50)
    recipient_name: str | None = Field(default=None, min_length=1, max_length=255)
    phone: str | None = Field(default=None, min_length=9, max_length=30)
    province: str | None = Field(default=None, min_length=2, max_length=120)
    ward: str | None = Field(default=None, min_length=2, max_length=120)
    street_address: str | None = Field(default=None, min_length=3, max_length=500)
    is_default: bool | None = None


class CustomerAddressOut(BaseModel):
    id: int
    label: str
    recipient_name: str
    phone: str
    province: str
    ward: str
    street_address: str
    is_default: bool
    created_at: datetime
    updated_at: datetime


class LoyaltyTransactionOut(BaseModel):
    id: int
    points: int
    balance_after: int
    reason: str
    reference_type: str
    reference_id: str | None = None
    created_at: datetime


class LoyaltyOverviewOut(BaseModel):
    summary: LoyaltyTierInfoOut
    transactions: list[LoyaltyTransactionOut] = Field(default_factory=list)


class QrScanRewardIn(BaseModel):
    qr_serial: str = Field(min_length=4, max_length=100)
    batch_code: str | None = Field(default=None, max_length=40)


class TraceQrWebhookIn(BaseModel):
    """Sự kiện quét QR chính hãng từ Dự án 3 (TXNG) cộng điểm tự động cho khách hàng."""

    qr_serial: str = Field(min_length=4, max_length=100)
    customer_id: int | None = None
    phone: str | None = Field(default=None, max_length=20)
    batch_code: str | None = Field(default=None, max_length=40)
    points: int = Field(default=50, ge=1, le=5000)


class QrScanRewardOut(BaseModel):
    awarded: bool
    already_claimed: bool = False
    points_added: int
    loyalty_points: int
    lifetime_points: int
    loyalty_tier: str
    loyalty_tier_label: str
    message: str


OAuthProviderLiteral = Literal["google", "zalo"]
