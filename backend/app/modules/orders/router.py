from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.request import client_ip
from app.modules.auth.deps import require_permission
from app.modules.orders import service
from app.modules.orders.schemas import OrderActionIn, OrderIn, OrderOut, OrderProductOption
from app.modules.users.models import User

router = APIRouter(prefix="/orders", tags=["orders"])
M = "ecom"


@router.get("/products", response_model=list[OrderProductOption])
async def list_order_products(
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.list_order_products(db)


@router.get("", response_model=list[OrderOut])
async def list_orders(
    status: str | None = None,
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.list_orders(db, status=status)


@router.get("/{order_id}", response_model=OrderOut)
async def get_order(
    order_id: int,
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.get_order(db, order_id)


@router.post("", response_model=OrderOut, status_code=201)
async def create_order(
    body: OrderIn,
    request: Request,
    actor: User = Depends(require_permission(M, "create")),
    db: AsyncSession = Depends(get_db),
):
    return await service.create_order(db, actor, body, client_ip(request))


@router.post("/{order_id}/confirm", response_model=OrderOut)
async def confirm_order(
    order_id: int,
    body: OrderActionIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.confirm_order(db, actor, order_id, body, client_ip(request))


@router.post("/{order_id}/ship", response_model=OrderOut)
async def ship_order(
    order_id: int,
    body: OrderActionIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.ship_order(db, actor, order_id, body, client_ip(request))


@router.post("/{order_id}/complete", response_model=OrderOut)
async def complete_order(
    order_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.complete_order(db, actor, order_id, client_ip(request))


@router.post("/{order_id}/cancel", response_model=OrderOut)
async def cancel_order(
    order_id: int,
    body: OrderActionIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.cancel_order(db, actor, order_id, body, client_ip(request))


@router.delete("/{order_id}", status_code=204)
async def delete_order(
    order_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "delete")),
    db: AsyncSession = Depends(get_db),
):
    await service.delete_order(db, actor, order_id, client_ip(request))
