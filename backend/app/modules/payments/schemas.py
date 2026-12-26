from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

PaymentProviderLiteral = Literal["vietqr", "vnpay", "momo", "cod"]


class PaymentInitiateIn(BaseModel):
    order_code: str = Field(min_length=4, max_length=40)
    provider: PaymentProviderLiteral
    return_url: str | None = Field(default=None, max_length=500)


class PaymentTransactionOut(BaseModel):
    id: int
    order_id: int
    order_code: str
    transaction_code: str
    provider: str
    provider_txn_id: str | None = None
    amount: Decimal
    currency: str
    status: str
    transfer_content: str | None = None
    qr_payload: str | None = None
    qr_image_url: str | None = None
    payment_url: str | None = None
    bank_code: str | None = None
    account_no: str | None = None
    account_name: str | None = None
    paid_at: datetime | None = None
    created_at: datetime


class PaymentOrderStatusOut(BaseModel):
    order_id: int
    order_code: str
    order_status: str
    order_status_label: str
    payment_method: str
    payment_status: str
    paid_at: datetime | None = None
    total_amount: Decimal
    transactions: list[PaymentTransactionOut] = Field(default_factory=list)


class VietQRWebhookIn(BaseModel):
    """Payload biến động số dư VietQR (tương thích Casso / SePay / Bank Webhook)."""

    provider_txn_id: str = Field(min_length=1, max_length=128)
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    content: str = Field(min_length=1, max_length=500)
    order_code: str | None = Field(default=None, max_length=40)
    bank_account: str | None = Field(default=None, max_length=64)


class MomoIpnIn(BaseModel):
    """Payload IPN chuẩn MoMo Payment v2 (ký HMAC-SHA256)."""

    partnerCode: str
    orderId: str
    requestId: str
    amount: int = Field(ge=0)
    orderInfo: str
    orderType: str = "momo_wallet"
    transId: int | str
    resultCode: int
    message: str
    payType: str = "qr"
    responseTime: int
    extraData: str = ""
    signature: str


class PaymentWebhookAckOut(BaseModel):
    ok: bool
    idempotent: bool = False
    provider: str
    order_code: str
    order_status: str
    order_status_label: str
    payment_status: str
    transaction_code: str
    rsp_code: str = "00"
    message: str = "Confirm Success"
