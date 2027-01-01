from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.phone import normalize_vn_phone

PaymentMethodLiteral = Literal["vietqr", "vnpay", "momo", "cod"]
OrderChannelLiteral = Literal["b2c", "b2b"]


class OrderItemIn(BaseModel):
    product_id: int = Field(gt=0)
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=6)
    unit_price: Decimal = Field(default=Decimal("0"), ge=0, max_digits=14, decimal_places=2)


class OrderIn(BaseModel):
    order_type: OrderChannelLiteral = "b2c"
    customer_name: str = Field(min_length=1, max_length=255)
    customer_phone: str | None = Field(default=None, max_length=30)
    shipping_address: str | None = Field(default=None, max_length=500)
    note: str | None = Field(default=None, max_length=1000)
    items: list[OrderItemIn] = Field(min_length=1)

    @field_validator("customer_name")
    @classmethod
    def customer_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Tên khách hàng không được để trống")
        return value

    @field_validator("customer_phone")
    @classmethod
    def vn_phone(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        return normalize_vn_phone(value)

    @model_validator(mode="after")
    def unique_products(self):
        pids = [item.product_id for item in self.items]
        if len(pids) != len(set(pids)):
            raise ValueError("Mỗi hàng hóa chỉ được xuất hiện một lần trong đơn hàng")
        return self


class EcomOrderCreateIn(BaseModel):
    """Dữ liệu đặt hàng từ Storefront TMĐT (T08.2 — tạo từ giỏ hàng đã giữ chỗ)."""

    channel: OrderChannelLiteral = "b2c"
    customer_name: str = Field(min_length=1, max_length=255)
    customer_phone: str = Field(min_length=8, max_length=30)
    customer_email: str | None = Field(default=None, max_length=255)
    shipping_address: str = Field(min_length=5, max_length=500)
    payment_method: PaymentMethodLiteral = "vietqr"
    shipping_fee: Decimal = Field(default=Decimal("0"), ge=0, max_digits=18, decimal_places=2)
    discount_amount: Decimal = Field(default=Decimal("0"), ge=0, max_digits=18, decimal_places=2)
    reservation_token: str | None = Field(default=None, max_length=64)
    item_ids: list[int] | None = Field(default=None)
    return_url: str | None = Field(default=None, max_length=500)
    note: str | None = Field(default=None, max_length=1000)

    @field_validator("customer_name", "customer_phone", "shipping_address")
    @classmethod
    def not_blank_fields(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Thông tin người nhận không được để trống")
        return cleaned


class OrderActionIn(BaseModel):
    note: str | None = Field(default=None, max_length=500)


class EcomTrackOtpRequestIn(BaseModel):
    """Yêu cầu gửi OTP tra cứu đơn hàng cho khách vãng lai (không tạo tài khoản)."""

    phone: str = Field(min_length=9, max_length=20)


class EcomTrackOtpRequestOut(BaseModel):
    sent: bool = True
    phone: str
    expires_in_seconds: int
    dev_otp: str | None = None
    message: str


class EcomTrackOtpVerifyIn(BaseModel):
    phone: str = Field(min_length=9, max_length=20)
    otp: str = Field(min_length=6, max_length=6)


class EcomTrackCancelIn(BaseModel):
    order_code: str = Field(min_length=4, max_length=80)
    track_token: str = Field(min_length=10, max_length=1000)
    note: str | None = Field(default=None, max_length=500)


class ShipScanIn(BaseModel):
    code: str = Field(min_length=1, max_length=300)


class ShipScanLotOut(BaseModel):
    lot_id: int
    lot_code: str
    batch_code: str | None = None
    expiry_date: date | None = None
    warehouse_name: str
    bin_code: str | None = None
    sku: str
    product_name: str
    unit: str
    quantity: Decimal
    scanned_at: datetime | None = None
    scanned_code: str | None = None


class ShipScanOut(BaseModel):
    """FR-ERP-10: lô nào của đơn đã quét mã xác nhận."""

    required: bool
    complete: bool
    lots: list[ShipScanLotOut]


class IssueNoteOut(BaseModel):
    """Phiếu xuất kho của đơn: đã lập chưa và các dòng hàng để in."""

    required: bool
    ready: bool
    note_no: str
    issued_at: datetime | None = None
    issued_by: str | None = None
    lines: list[ShipScanLotOut]


class OrderMergeIn(BaseModel):
    order_ids: list[int] = Field(min_length=2, max_length=50)

    @field_validator("order_ids")
    @classmethod
    def distinct(cls, value: list[int]) -> list[int]:
        if len(set(value)) != len(value):
            raise ValueError("Danh sách đơn cần gộp bị trùng")
        return value


class OrderReturnIn(BaseModel):
    reason: str = Field(min_length=1, max_length=500)
    restock: bool = True
    refunded: bool = False

    @field_validator("reason")
    @classmethod
    def reason_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Cần ghi lý do hoàn hàng")
        return value


class OrderRecipientIn(BaseModel):
    """Bổ sung hoặc sửa nơi nhận của đơn chưa xuất kho. Để trống nghĩa là giữ nguyên."""

    customer_phone: str | None = Field(default=None, max_length=30)
    shipping_address: str | None = Field(default=None, max_length=500)

    @field_validator("customer_phone")
    @classmethod
    def vn_phone(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        return normalize_vn_phone(value)

    @field_validator("shipping_address")
    @classmethod
    def clean_address(cls, value: str | None) -> str | None:
        cleaned = (value or "").strip()
        if not cleaned:
            return None
        if len(cleaned) < 5:
            raise ValueError("Địa chỉ giao hàng quá ngắn")
        return cleaned

    @model_validator(mode="after")
    def something_to_change(self):
        if not self.customer_phone and not self.shipping_address:
            raise ValueError("Nhập số điện thoại hoặc địa chỉ cần cập nhật")
        return self


class SenderOut(BaseModel):
    """Người gửi in trên phiếu giao hàng nội bộ."""

    name: str
    phone: str
    address: str


class PickListOrderOut(BaseModel):
    id: int
    order_code: str
    customer_name: str


class PickListShareOut(BaseModel):
    order_code: str
    quantity: Decimal


class PickListLineOut(BaseModel):
    lot_id: int
    lot_code: str
    batch_code: str | None = None
    expiry_date: date | None = None
    warehouse_name: str
    bin_code: str | None = None
    sku: str
    product_name: str
    unit: str
    quantity: Decimal
    orders: list[PickListShareOut]


class PickListOut(BaseModel):
    orders: list[PickListOrderOut]
    lines: list[PickListLineOut]


class OrderPaymentSummaryOut(BaseModel):
    id: int
    transaction_code: str
    provider: str
    status: str
    amount: Decimal
    currency: str
    transfer_content: str | None = None
    qr_payload: str | None = None
    qr_image_url: str | None = None
    payment_url: str | None = None
    bank_code: str | None = None
    account_no: str | None = None
    account_name: str | None = None
    paid_at: datetime | None = None


class OrderLotAllocationOut(BaseModel):
    id: int
    lot_id: int
    batch_id: int | None = None
    lot_code: str
    quantity: Decimal
    status: str


class OrderItemOut(BaseModel):
    id: int
    product_id: int
    variant_id: int | None = None
    batch_id: int | None = None
    batch_code: str | None = None
    sku: str
    product_name: str
    unit: str
    quantity: Decimal
    unit_price: Decimal
    line_total: Decimal
    position: int
    allocations: list[OrderLotAllocationOut]


class OrderOut(BaseModel):
    id: int
    order_code: str
    order_type: str
    order_type_label: str
    channel: str
    source: str
    status: str
    status_label: str
    is_returned: bool = False
    payment_method: str
    payment_method_label: str
    payment_status: str
    payment_status_label: str
    paid_at: datetime | None = None
    customer_id: int | None = None
    customer_name: str
    customer_phone: str | None
    customer_email: str | None = None
    shipping_address: str | None
    subtotal_amount: Decimal
    shipping_fee: Decimal
    discount_amount: Decimal
    total_amount: Decimal
    reservation_token: str | None = None
    shipping_provider: str | None = None
    tracking_no: str | None = None
    shipping_status: str | None = None
    shipping_status_label: str | None = None
    shipping_events: list[dict] = Field(default_factory=list)
    note: str | None
    created_by_id: int | None = None
    confirmed_by_id: int | None
    confirmed_at: datetime | None
    shipped_at: datetime | None
    completed_at: datetime | None
    cancelled_at: datetime | None
    created_at: datetime
    updated_at: datetime
    items: list[OrderItemOut]
    payment: OrderPaymentSummaryOut | None = None


class OrderProductOption(BaseModel):
    id: int
    sku: str
    name: str
    unit: str
    available_quantity: Decimal


class EcomTrackOrdersOut(BaseModel):
    phone: str
    track_token: str
    orders: list[OrderOut] = Field(default_factory=list)
