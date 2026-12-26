import uuid

from fastapi import APIRouter, Body, Depends, Header, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.modules.auth.deps import get_current_user, get_optional_user, require_permission
from app.modules.cart import service
from app.modules.cart.schemas import (
    CartItemAddIn,
    CartItemUpdateIn,
    CartMergeIn,
    CartOut,
    CartReserveIn,
    CartReserveOut,
    ReleaseExpiredOut,
)
from app.modules.cart.service import CartOwner
from app.modules.users.models import User

router = APIRouter(prefix="/ecom/cart", tags=["ecom-cart"])


def _resolve_owner(
    user: User | None,
    x_cart_session: str | None,
    session_id: str | None,
    *,
    auto_create: bool = False,
) -> CartOwner:
    if user is not None:
        return CartOwner(customer_id=user.id)
    sid = (x_cart_session or session_id or "").strip()
    if not sid and auto_create:
        sid = uuid.uuid4().hex
    return CartOwner(session_id=sid or None)


@router.get("", response_model=CartOut)
async def get_cart(
    x_cart_session: str | None = Header(default=None, alias="X-Cart-Session"),
    session_id: str | None = Query(default=None),
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    owner = _resolve_owner(user, x_cart_session, session_id)
    return await service.get_cart(db, owner)


@router.post("/items", response_model=CartOut, status_code=201)
async def add_cart_item(
    body: CartItemAddIn,
    response: Response,
    x_cart_session: str | None = Header(default=None, alias="X-Cart-Session"),
    session_id: str | None = Query(default=None),
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    owner = _resolve_owner(user, x_cart_session, session_id, auto_create=True)
    cart = await service.add_cart_item(db, owner, body)
    if cart.session_id:
        response.headers["X-Cart-Session"] = cart.session_id
    return cart


@router.patch("/items/{item_id}", response_model=CartOut)
async def update_cart_item(
    item_id: int,
    body: CartItemUpdateIn,
    x_cart_session: str | None = Header(default=None, alias="X-Cart-Session"),
    session_id: str | None = Query(default=None),
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    owner = _resolve_owner(user, x_cart_session, session_id)
    return await service.update_cart_item(db, owner, item_id, body)


@router.delete("/items/{item_id}", response_model=CartOut)
async def delete_cart_item(
    item_id: int,
    x_cart_session: str | None = Header(default=None, alias="X-Cart-Session"),
    session_id: str | None = Query(default=None),
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    owner = _resolve_owner(user, x_cart_session, session_id)
    return await service.delete_cart_item(db, owner, item_id)


@router.delete("", response_model=CartOut)
async def clear_cart(
    x_cart_session: str | None = Header(default=None, alias="X-Cart-Session"),
    session_id: str | None = Query(default=None),
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    owner = _resolve_owner(user, x_cart_session, session_id)
    return await service.clear_cart(db, owner)


@router.post("/merge", response_model=CartOut)
async def merge_guest_cart(
    body: CartMergeIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await service.merge_guest_cart(db, user, body.session_id)


@router.post("/reserve", response_model=CartReserveOut, status_code=201)
async def reserve_cart(
    body: CartReserveIn | None = Body(default=None),
    x_cart_session: str | None = Header(default=None, alias="X-Cart-Session"),
    session_id: str | None = Query(default=None),
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    owner = _resolve_owner(user, x_cart_session, session_id)
    return await service.reserve_cart(db, owner, item_ids=body.item_ids if body else None)


@router.post("/release-expired", response_model=ReleaseExpiredOut)
async def trigger_release_expired(
    _: User = Depends(require_permission("ecom", "update")),
    db: AsyncSession = Depends(get_db),
):
    released = await service.release_expired_reservations(db)
    return ReleaseExpiredOut(released_count=released)
