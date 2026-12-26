from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator

ShippingProviderLiteral = Literal["ghtk", "ghn", "viettelpost"]


class ShippingWeightItemIn(BaseModel):
    variant_id: int = Field(gt=0)
    quantity: int = Field(default=1, ge=1, le=999)


class ShippingCalculateIn(BaseModel):
    """Yêu cầu tính phí vận chuyển theo tổng khối lượng & địa chỉ nhận hàng (T09.3)."""

    province: str = Field(min_length=2, max_length=120)
    district: str = Field(min_length=2, max_length=120)
    ward: str | None = Field(default=None, max_length=120)
    address: str | None = Field(default=None, max_length=500)
    weight_grams: int | None = Field(default=None, gt=0, le=500_000)
    items: list[ShippingWeightItemIn] | None = Field(default=None)
    order_value: Decimal = Field(default=Decimal("0"), ge=0, max_digits=18, decimal_places=2)
    provider: ShippingProviderLiteral | None = None
    # Mã huyện/xã GHN (tùy chọn khi dùng live GHN API)
    ghn_to_district_id: int | None = None
    ghn_to_ward_code: str | None = None

    @field_validator("province", "district")
    @classmethod
    def strip_required(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Tỉnh/Thành phố và Quận/Huyện không được để trống")
        return s


class ShippingQuoteOut(BaseModel):
    provider: str
    provider_name: str
    service_name: str
    fee: Decimal
    insurance_fee: Decimal = Decimal("0.00")
    total_fee: Decimal
    estimated_days: str
    mode: Literal["live", "sandbox"] = "sandbox"


class ShippingCalculateOut(BaseModel):
    total_weight_grams: int
    province: str
    district: str
    quotes: list[ShippingQuoteOut] = Field(default_factory=list)


class CreateShipmentIn(BaseModel):
    """Tạo vận đơn 1 chạm từ Admin (T09.4)."""

    provider: ShippingProviderLiteral = "ghtk"
    province: str | None = Field(default=None, max_length=120)
    district: str | None = Field(default=None, max_length=120)
    ward: str | None = Field(default=None, max_length=120)
    weight_grams: int | None = Field(default=None, gt=0, le=500_000)
    note: str | None = Field(default=None, max_length=500)
    ghn_to_district_id: int | None = None
    ghn_to_ward_code: str | None = None


class ShipmentCreatedOut(BaseModel):
    order_id: int
    order_code: str
    order_status: str
    provider: str
    provider_name: str
    tracking_no: str
    shipping_status: str
    shipping_status_label: str
    fee: Decimal
    estimated_delivery: str | None = None
    mode: Literal["live", "sandbox"] = "sandbox"


class TrackingEventOut(BaseModel):
    status: str
    status_label: str
    raw_status: str
    description: str
    location: str | None = None
    timestamp: str
    provider: str


class TrackingOut(BaseModel):
    tracking_no: str
    order_code: str | None = None
    provider: str
    provider_name: str
    status: str
    status_label: str
    raw_status: str | None = None
    events: list[TrackingEventOut] = Field(default_factory=list)
    mode: Literal["live", "sandbox"] = "sandbox"


class ShippingWebhookAckOut(BaseModel):
    ok: bool = True
    idempotent: bool = False
    provider: str
    tracking_no: str
    order_code: str
    order_status: str
    shipping_status: str
    shipping_status_label: str
    payment_status: str
    updated_at: datetime
