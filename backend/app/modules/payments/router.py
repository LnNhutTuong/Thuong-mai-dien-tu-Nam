from fastapi import APIRouter, Depends, Header, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.request import client_ip
from app.modules.auth.deps import get_optional_user
from app.modules.cart.service import CartOwner
from app.modules.payments import service
from app.modules.payments.schemas import (
    MomoIpnIn,
    PaymentInitiateIn,
    PaymentOrderStatusOut,
    PaymentTransactionOut,
    PaymentWebhookAckOut,
    VietQRWebhookIn,
)
from app.modules.users.models import User

router = APIRouter(prefix="/ecom/payments", tags=["ecom-payments"])


def _resolve_owner(
    user: User | None,
    x_cart_session: str | None,
    session_id: str | None,
) -> CartOwner:
    if user is not None:
        return CartOwner(customer_id=user.id)
    sid = (x_cart_session or session_id or "").strip()
    return CartOwner(session_id=sid or None)


@router.post("/initiate", response_model=PaymentTransactionOut, status_code=201)
async def initiate_payment(
    body: PaymentInitiateIn,
    request: Request,
    x_cart_session: str | None = Header(default=None, alias="X-Cart-Session"),
    session_id: str | None = Query(default=None),
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    owner = _resolve_owner(user, x_cart_session, session_id)
    return await service.initiate_payment(db, owner, body, client_ip(request))


@router.get("/orders/{order_code}", response_model=PaymentOrderStatusOut)
async def get_order_payment_status(
    order_code: str,
    x_cart_session: str | None = Header(default=None, alias="X-Cart-Session"),
    session_id: str | None = Query(default=None),
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    owner = _resolve_owner(user, x_cart_session, session_id)
    return await service.get_order_payment_status(db, order_code, owner)


@router.post("/webhooks/vietqr", response_model=PaymentWebhookAckOut)
async def vietqr_webhook(
    body: VietQRWebhookIn,
    request: Request,
    x_webhook_secret: str | None = Header(default=None, alias="X-Webhook-Secret"),
    authorization: str | None = Header(default=None, alias="Authorization"),
    x_webhook_signature: str | None = Header(default=None, alias="X-Webhook-Signature"),
    x_webhook_timestamp: str | None = Header(default=None, alias="X-Webhook-Timestamp"),
    db: AsyncSession = Depends(get_db),
):
    raw_body = await request.body()
    service.verify_vietqr_webhook_auth(
        raw_body=raw_body,
        webhook_secret_header=x_webhook_secret,
        authorization_header=authorization,
        signature_header=x_webhook_signature,
        timestamp_header=x_webhook_timestamp,
    )
    return await service.handle_vietqr_webhook(db, body, client_ip(request))


@router.get("/webhooks/vnpay", response_model=PaymentWebhookAckOut)
@router.post("/webhooks/vnpay", response_model=PaymentWebhookAckOut)
async def vnpay_ipn(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    params: dict[str, str] = {k: str(v) for k, v in request.query_params.items()}
    if request.method == "POST" and not params:
        content_type = (request.headers.get("content-type") or "").lower()
        if "application/json" in content_type:
            json_body = await request.json()
            if isinstance(json_body, dict):
                params = {k: str(v) for k, v in json_body.items()}
        else:
            form_data = await request.form()
            params = {k: str(v) for k, v in form_data.items()}
    return await service.handle_vnpay_ipn(db, params, client_ip(request))


@router.post("/webhooks/momo", response_model=PaymentWebhookAckOut)
async def momo_ipn(
    body: MomoIpnIn,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    return await service.handle_momo_ipn(db, body, client_ip(request))
