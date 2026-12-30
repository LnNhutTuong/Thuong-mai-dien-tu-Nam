from fastapi import APIRouter, Depends, Header, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.modules.customers import service
from app.modules.customers.deps import get_current_customer
from app.modules.customers.models import Customer
from app.modules.customers.schemas import (
    CustomerAddressIn,
    CustomerAddressOut,
    CustomerAddressUpdateIn,
    CustomerAuthOut,
    CustomerProfileOut,
    CustomerProfileUpdateIn,
    LoyaltyOverviewOut,
    OAuthLoginIn,
    OAuthProviderLiteral,
    OtpRequestIn,
    OtpRequestOut,
    OtpVerifyIn,
    QrScanRewardIn,
    QrScanRewardOut,
    TraceQrWebhookIn,
)
from app.modules.orders.schemas import OrderOut

router = APIRouter()


# ---------------- T11.2: Đăng nhập Khách hàng (SĐT OTP + Google/Zalo OAuth) ----------------
@router.post("/ecom/auth/otp/request", response_model=OtpRequestOut, tags=["ecom-auth"])
async def request_otp(body: OtpRequestIn):
    return await service.request_otp(body)


@router.post("/ecom/auth/otp/verify", response_model=CustomerAuthOut, tags=["ecom-auth"])
async def verify_otp(body: OtpVerifyIn, db: AsyncSession = Depends(get_db)):
    return await service.verify_otp_and_login(db, body)


@router.post("/ecom/auth/oauth/{provider}", response_model=CustomerAuthOut, tags=["ecom-auth"])
async def oauth_login(
    provider: OAuthProviderLiteral,
    body: OAuthLoginIn,
    db: AsyncSession = Depends(get_db),
):
    return await service.oauth_login(db, provider, body)


# ---------------- T11.3: Hồ sơ, Sổ địa chỉ, Lịch sử đơn & Hóa đơn PDF ----------------
@router.get("/ecom/customer/me", response_model=CustomerProfileOut, tags=["ecom-customer"])
async def get_me(customer: Customer = Depends(get_current_customer)):
    return await service.get_profile(customer)


@router.patch("/ecom/customer/me", response_model=CustomerProfileOut, tags=["ecom-customer"])
async def update_me(
    body: CustomerProfileUpdateIn,
    customer: Customer = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db),
):
    return await service.update_profile(db, customer, body)


@router.get(
    "/ecom/customer/addresses",
    response_model=list[CustomerAddressOut],
    tags=["ecom-customer"],
)
async def list_addresses(
    customer: Customer = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db),
):
    return await service.list_addresses(db, customer)


@router.post(
    "/ecom/customer/addresses",
    response_model=CustomerAddressOut,
    status_code=201,
    tags=["ecom-customer"],
)
async def create_address(
    body: CustomerAddressIn,
    customer: Customer = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db),
):
    return await service.create_address(db, customer, body)


@router.patch(
    "/ecom/customer/addresses/{address_id}",
    response_model=CustomerAddressOut,
    tags=["ecom-customer"],
)
async def update_address(
    address_id: int,
    body: CustomerAddressUpdateIn,
    customer: Customer = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db),
):
    return await service.update_address(db, customer, address_id, body)


@router.delete(
    "/ecom/customer/addresses/{address_id}",
    status_code=204,
    tags=["ecom-customer"],
)
async def delete_address(
    address_id: int,
    customer: Customer = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db),
):
    await service.delete_address(db, customer, address_id)


@router.get("/ecom/customer/orders", response_model=list[OrderOut], tags=["ecom-customer"])
async def list_customer_orders(
    customer: Customer = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db),
):
    return await service.list_customer_orders(db, customer)


@router.get(
    "/ecom/customer/orders/{order_code}",
    response_model=OrderOut,
    tags=["ecom-customer"],
)
async def get_customer_order(
    order_code: str,
    customer: Customer = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db),
):
    return await service.get_customer_order_detail(db, customer, order_code)


@router.get("/ecom/customer/orders/{order_code}/invoice.pdf", tags=["ecom-customer"])
async def download_customer_invoice_pdf(
    order_code: str,
    customer: Customer = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db),
):
    pdf_bytes, filename = await service.generate_customer_invoice_pdf(db, customer, order_code)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ---------------- T11.4: Tích điểm & Hạng thành viên + Sự kiện quét QR Dự án 3 ----------------
@router.get("/ecom/customer/loyalty", response_model=LoyaltyOverviewOut, tags=["ecom-customer"])
async def get_loyalty(
    customer: Customer = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db),
):
    return await service.get_loyalty_overview(db, customer)


@router.post(
    "/ecom/customer/loyalty/qr-scan",
    response_model=QrScanRewardOut,
    tags=["ecom-customer"],
)
async def claim_qr_scan(
    body: QrScanRewardIn,
    customer: Customer = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db),
):
    return await service.claim_qr_scan_reward(db, customer, body)


@router.post(
    "/ecom/loyalty/webhooks/qr-scan",
    response_model=QrScanRewardOut,
    tags=["ecom-customer"],
)
async def trace_qr_scan_webhook(
    body: TraceQrWebhookIn,
    x_webhook_secret: str | None = Header(default=None, alias="X-Webhook-Secret"),
    db: AsyncSession = Depends(get_db),
):
    return await service.handle_trace_qr_webhook(db, x_webhook_secret, body)
