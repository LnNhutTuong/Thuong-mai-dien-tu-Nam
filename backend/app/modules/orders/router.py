from fastapi import APIRouter, Body, Depends, Header, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.request import client_ip
from app.core.errors import ForbiddenError
from app.modules.auth.deps import get_current_user, get_optional_user, has_permission, require_permission
from app.modules.cart.service import CartOwner
from app.modules.customers.deps import get_optional_customer
from app.modules.customers.models import Customer
from app.modules.orders import issue_note, service, ship_scan
from app.modules.orders.schemas import (
    EcomOrderCreateIn,
    EcomTrackCancelIn,
    EcomTrackOrdersOut,
    EcomTrackOtpRequestIn,
    EcomTrackOtpRequestOut,
    EcomTrackOtpVerifyIn,
    IssueNoteOut,
    OrderActionIn,
    OrderIn,
    OrderMergeIn,
    OrderOut,
    OrderProductOption,
    OrderRecipientIn,
    OrderReturnIn,
    PickListOut,
    SenderOut,
    ShipScanIn,
    ShipScanOut,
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


# ---------------- T08.2: Storefront Đặt hàng từ Giỏ đã giữ chỗ (/api/v1/ecom/orders) ----------------
@router.post("/ecom/orders", response_model=OrderOut, status_code=201, tags=["ecom-orders"])
async def create_ecom_order(
    body: EcomOrderCreateIn,
    request: Request,
    x_cart_session: str | None = Header(default=None, alias="X-Cart-Session"),
    session_id: str | None = Query(default=None),
    user: User | None = Depends(get_optional_user),
    customer: Customer | None = Depends(get_optional_customer),
    db: AsyncSession = Depends(get_db),
):
    owner = _resolve_owner(user, x_cart_session, session_id)
    return await service.create_ecom_order(
        db, owner, body, client_ip(request), ecom_customer_id=customer.id if customer else None
    )


@router.post("/ecom/orders/track/request-otp", response_model=EcomTrackOtpRequestOut, tags=["ecom-orders"])
async def request_track_order_otp(body: EcomTrackOtpRequestIn):
    return await service.request_track_otp(body.phone)


@router.post("/ecom/orders/track/verify-otp", response_model=EcomTrackOrdersOut, tags=["ecom-orders"])
async def verify_track_order_otp(
    body: EcomTrackOtpVerifyIn,
    db: AsyncSession = Depends(get_db),
):
    return await service.verify_track_otp_and_list_orders(db, body.phone, body.otp)


@router.post("/ecom/orders/track/cancel", response_model=OrderOut, tags=["ecom-orders"])
async def cancel_tracked_ecom_order(
    body: EcomTrackCancelIn,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    return await service.cancel_ecom_order_by_track_token(
        db, body.order_code, body.track_token, body.note, client_ip(request)
    )


@router.get("/ecom/orders/{order_code}", response_model=OrderOut, tags=["ecom-orders"])
async def get_ecom_order(
    order_code: str,
    x_cart_session: str | None = Header(default=None, alias="X-Cart-Session"),
    session_id: str | None = Query(default=None),
    user: User | None = Depends(get_optional_user),
    customer: Customer | None = Depends(get_optional_customer),
    db: AsyncSession = Depends(get_db),
):
    owner = _resolve_owner(user, x_cart_session, session_id)
    return await service.get_ecom_order_by_code(
        db, order_code, owner, ecom_customer_id=customer.id if customer else None
    )


@router.post("/ecom/orders/{order_code}/cancel", response_model=OrderOut, tags=["ecom-orders"])
async def cancel_ecom_order(
    order_code: str,
    request: Request,
    body: OrderActionIn = Body(default_factory=OrderActionIn),
    x_cart_session: str | None = Header(default=None, alias="X-Cart-Session"),
    session_id: str | None = Query(default=None),
    user: User | None = Depends(get_optional_user),
    customer: Customer | None = Depends(get_optional_customer),
    db: AsyncSession = Depends(get_db),
):
    owner = _resolve_owner(user, x_cart_session, session_id)
    return await service.cancel_ecom_order_by_code(
        db,
        order_code,
        owner,
        note=body.note,
        ip=client_ip(request),
        ecom_customer_id=customer.id if customer else None,
    )


# ---------------- T08.3: Admin Quản trị Đơn hàng TMĐT (/api/v1/admin/orders) ----------------
@router.get("/admin/orders", response_model=list[OrderOut], tags=["admin-orders"])
async def list_admin_orders(
    status: str | None = None,
    channel: str | None = None,
    payment_status: str | None = None,
    payment_method: str | None = None,
    source: str | None = None,
    search: str | None = None,
    limit: int | None = Query(default=None, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.list_orders(
        db,
        status=status,
        channel=channel,
        payment_status=payment_status,
        payment_method=payment_method,
        source=source,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/admin/orders/{order_id}", response_model=OrderOut, tags=["admin-orders"])
async def get_admin_order(
    order_id: int,
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.get_order(db, order_id)


@router.post("/admin/orders/{order_id}/confirm", response_model=OrderOut, tags=["admin-orders"])
async def confirm_admin_order(
    order_id: int,
    request: Request,
    body: OrderActionIn = Body(default_factory=OrderActionIn),
    actor: User = Depends(require_permission(M, "approve")),
    db: AsyncSession = Depends(get_db),
):
    return await service.confirm_order(db, actor, order_id, body, client_ip(request))


async def _can_scan(
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> User:
    """Quét mã, lập phiếu là việc của kho: thủ kho (quyền kho) hoặc người được sửa đơn."""
    if await has_permission(db, user, "warehouse", "update") or await has_permission(db, user, M, "update"):
        return user
    raise ForbiddenError("Bạn không có quyền thực hiện thao tác này")


@router.get("/admin/orders/{order_id}/scan", response_model=ShipScanOut, tags=["admin-orders"])
async def get_ship_scan(
    order_id: int,
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await ship_scan.scan_status(db, order_id)


@router.post("/admin/orders/{order_id}/scan", response_model=ShipScanOut, tags=["admin-orders"])
async def scan_ship_code(
    order_id: int,
    body: ShipScanIn,
    request: Request,
    actor: User = Depends(_can_scan),
    db: AsyncSession = Depends(get_db),
):
    return await ship_scan.scan_code(db, actor, order_id, body.code, client_ip(request))


@router.get("/admin/orders/{order_id}/issue-note", response_model=IssueNoteOut, tags=["admin-orders"])
async def get_issue_note(
    order_id: int,
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await issue_note.note_status(db, order_id)


@router.post("/admin/orders/{order_id}/issue-note", response_model=IssueNoteOut, tags=["admin-orders"])
async def create_issue_note(
    order_id: int,
    request: Request,
    actor: User = Depends(_can_scan),
    db: AsyncSession = Depends(get_db),
):
    return await issue_note.create_note(db, actor, order_id, client_ip(request))


@router.post("/admin/orders/{order_id}/ship", response_model=OrderOut, tags=["admin-orders"])
async def ship_admin_order(
    order_id: int,
    request: Request,
    body: OrderActionIn = Body(default_factory=OrderActionIn),
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.ship_order(db, actor, order_id, body, client_ip(request))


@router.post("/admin/orders/{order_id}/complete", response_model=OrderOut, tags=["admin-orders"])
async def complete_admin_order(
    order_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.complete_order(db, actor, order_id, client_ip(request))


@router.post("/admin/orders/{order_id}/cancel", response_model=OrderOut, tags=["admin-orders"])
async def cancel_admin_order(
    order_id: int,
    request: Request,
    body: OrderActionIn = Body(default_factory=OrderActionIn),
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.cancel_order(db, actor, order_id, body, client_ip(request))


# ---------------- Dự án 2 ERP (/api/v1/orders — giữ tương thích ngược 100%) ----------------
@router.get("/orders/products", response_model=list[OrderProductOption], tags=["orders"])
async def list_order_products(
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.list_order_products(db)


# Khai báo trước /orders/{order_id} để "sender", "pick-list" không bị hiểu là mã đơn
@router.get("/orders/sender", response_model=SenderOut, tags=["orders"])
async def get_sender(_: User = Depends(require_permission(M, "view"))):
    return SenderOut(
        name=settings.shipping_origin_name,
        phone=settings.shipping_origin_phone,
        address=settings.shipping_origin_address,
    )


@router.get("/orders/pick-list", response_model=PickListOut, tags=["orders"])
async def get_pick_list(
    ids: list[int] = Query(),
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.pick_list(db, ids)


@router.post("/orders/merge", response_model=OrderOut, tags=["orders"])
async def merge_orders(
    body: OrderMergeIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.merge_orders(db, actor, body, client_ip(request))


@router.patch("/orders/{order_id}/recipient", response_model=OrderOut, tags=["orders"])
async def update_recipient(
    order_id: int,
    body: OrderRecipientIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.update_recipient(db, actor, order_id, body, client_ip(request))


@router.post("/orders/{order_id}/return", response_model=OrderOut, tags=["orders"])
async def return_order(
    order_id: int,
    body: OrderReturnIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.return_order(db, actor, order_id, body, client_ip(request))


@router.post("/orders/{order_id}/refund", response_model=OrderOut, tags=["orders"])
async def refund_returned_order(
    order_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.refund_returned_order(db, actor, order_id, client_ip(request))


@router.get("/orders", response_model=list[OrderOut], tags=["orders"])
async def list_orders(
    status: str | None = None,
    limit: int | None = Query(default=None, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.list_orders(db, status=status, limit=limit, offset=offset)


@router.get("/orders/{order_id}", response_model=OrderOut, tags=["orders"])
async def get_order(
    order_id: int,
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.get_order(db, order_id)


@router.post("/orders", response_model=OrderOut, status_code=201, tags=["orders"])
async def create_order(
    body: OrderIn,
    request: Request,
    actor: User = Depends(require_permission(M, "create")),
    db: AsyncSession = Depends(get_db),
):
    return await service.create_order(db, actor, body, client_ip(request))


@router.post("/orders/{order_id}/confirm", response_model=OrderOut, tags=["orders"])
async def confirm_order(
    order_id: int,
    body: OrderActionIn,
    request: Request,
    actor: User = Depends(require_permission(M, "approve")),
    db: AsyncSession = Depends(get_db),
):
    return await service.confirm_order(db, actor, order_id, body, client_ip(request))


@router.post("/orders/{order_id}/ship", response_model=OrderOut, tags=["orders"])
async def ship_order(
    order_id: int,
    body: OrderActionIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.ship_order(db, actor, order_id, body, client_ip(request))


@router.post("/orders/{order_id}/complete", response_model=OrderOut, tags=["orders"])
async def complete_order(
    order_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.complete_order(db, actor, order_id, client_ip(request))


@router.post("/orders/{order_id}/cancel", response_model=OrderOut, tags=["orders"])
async def cancel_order(
    order_id: int,
    body: OrderActionIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.cancel_order(db, actor, order_id, body, client_ip(request))


@router.delete("/orders/{order_id}", status_code=204, tags=["orders"])
async def delete_order(
    order_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "delete")),
    db: AsyncSession = Depends(get_db),
):
    await service.delete_order(db, actor, order_id, client_ip(request))
