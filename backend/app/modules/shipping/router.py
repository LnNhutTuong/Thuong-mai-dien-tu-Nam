from fastapi import APIRouter, Body, Depends, Header, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import UnprocessableError
from app.core.request import client_ip
from app.modules.auth.deps import get_optional_user, require_permission
from app.modules.cart.service import CartOwner
from app.modules.shipping import service
from app.modules.shipping.schemas import (
    CreateShipmentIn,
    ShipmentCreatedOut,
    ShippingCalculateIn,
    ShippingCalculateOut,
    ShippingWebhookAckOut,
    TrackingOut,
)
from app.modules.users.models import User

router = APIRouter()
M = "ecom"


def _resolve_owner(
    user: User | None,
    x_cart_session: str | None,
    session_id: str | None,
) -> CartOwner:
    if user is not None:
        return CartOwner(customer_id=user.id)
    sid = (x_cart_session or session_id or "").strip()
    return CartOwner(session_id=sid or None)


# ---------------- T09.3: Tính phí ship tự động ----------------
@router.post("/ecom/shipping/calculate", response_model=ShippingCalculateOut, tags=["ecom-shipping"])
async def calculate_shipping(
    body: ShippingCalculateIn,
    x_cart_session: str | None = Header(default=None, alias="X-Cart-Session"),
    session_id: str | None = Query(default=None),
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    owner = _resolve_owner(user, x_cart_session, session_id)
    return await service.calculate_shipping(db, owner, body)


# ---------------- Tra cứu hành trình vận đơn ----------------
@router.get("/ecom/shipping/track/{tracking_no}", response_model=TrackingOut, tags=["ecom-shipping"])
async def track_shipment(
    tracking_no: str,
    provider: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    return await service.track_shipment(db, tracking_no, provider)


# ---------------- T09.5: Webhook trạng thái giao hàng thời gian thực từ 3PL ----------------
@router.post(
    "/ecom/shipping/webhooks/{provider}",
    response_model=ShippingWebhookAckOut,
    tags=["ecom-shipping"],
)
async def shipping_webhook(
    provider: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    raw_body = await request.body()
    try:
        payload = await request.json()
    except Exception as exc:
        raise UnprocessableError("Payload JSON của Webhook 3PL không hợp lệ") from exc
    if not isinstance(payload, dict):
        raise UnprocessableError("Payload Webhook 3PL phải là JSON object")
    return await service.handle_shipping_webhook(
        db=db,
        provider_code=provider,
        raw_body=raw_body,
        headers=request.headers,
        payload=payload,
        ip=client_ip(request),
    )


# ---------------- T09.4: Admin tạo vận đơn 1 chạm & lưu tracking_no ----------------
@router.post(
    "/admin/orders/{order_id}/create-shipment",
    response_model=ShipmentCreatedOut,
    status_code=201,
    tags=["admin-shipping"],
)
async def create_order_shipment(
    order_id: int,
    request: Request,
    body: CreateShipmentIn = Body(default_factory=CreateShipmentIn),
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.create_order_shipment(db, actor, order_id, body, client_ip(request))


@router.get(
    "/admin/orders/{order_id}/tracking",
    response_model=TrackingOut,
    tags=["admin-shipping"],
)
async def get_admin_order_tracking(
    order_id: int,
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.track_order_by_id(db, order_id)
