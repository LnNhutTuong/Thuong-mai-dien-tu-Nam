from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.request import client_ip
from app.modules.auth.deps import has_permission, require_permission
from app.modules.inventory import cartons, service
from app.modules.inventory.schemas import (
    FefoOperationOut,
    InventoryFormOptionsOut,
    InventoryLotOut,
    IssueBatchBomIn,
    IssueFefoIn,
    LotCartonsCreateIn,
    LotCartonsOut,
    LotPackagingOut,
    LotReservationActionIn,
    ReceiveLotIn,
    StockAlertsOut,
    StockMovementOut,
    UpdateLotIn,
)
from app.modules.users.models import User

router = APIRouter(prefix="/inventory", tags=["inventory"])
M = "warehouse"


@router.get("/form-options", response_model=InventoryFormOptionsOut)
async def get_form_options(
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.get_form_options(db)


@router.get("/lots", response_model=list[InventoryLotOut])
async def list_lots(
    warehouse_id: int | None = None,
    product_id: int | None = None,
    q: str | None = None,
    include_empty: bool = False,
    user: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    # giá nhập chỉ cho người lập phiếu nhập, quản lý trại và kế toán.
    # Sales có finance:view cho đơn hàng nên phải loại riêng (ma trận phân quyền trong đặc tả).
    show_cost = await has_permission(db, user, M, "create") or (
        user.role.code != "sales_cs" and await has_permission(db, user, "finance", "view")
    )
    return await service.list_lots(
        db,
        warehouse_id=warehouse_id,
        product_id=product_id,
        q=q,
        include_empty=include_empty,
        show_cost=show_cost,
    )


@router.get("/alerts", response_model=StockAlertsOut)
async def stock_alerts(
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.stock_alerts(db)


@router.get("/movements", response_model=list[StockMovementOut])
async def list_movements(
    limit: int = 100,
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.list_movements(db, limit=min(max(limit, 1), 500))


@router.post("/lots/receive", response_model=InventoryLotOut, status_code=201)
async def receive_lot(
    body: ReceiveLotIn,
    request: Request,
    actor: User = Depends(require_permission(M, "create")),
    db: AsyncSession = Depends(get_db),
):
    return await service.receive_lot(db, actor, body, client_ip(request))


@router.put("/lots/{lot_id}", response_model=InventoryLotOut)
async def update_lot(
    lot_id: int,
    body: UpdateLotIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.update_lot(db, actor, lot_id, body, client_ip(request))


@router.delete("/lots/{lot_id}", status_code=204)
async def delete_lot(
    lot_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "delete")),
    db: AsyncSession = Depends(get_db),
):
    await service.delete_lot(db, actor, lot_id, client_ip(request))


@router.post("/issue-fefo", response_model=FefoOperationOut)
async def issue_fefo(
    body: IssueFefoIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.issue_fefo(db, actor, body, client_ip(request))


@router.post("/reserve-fefo", response_model=FefoOperationOut)
async def reserve_fefo(
    body: IssueFefoIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.reserve_fefo(db, actor, body, client_ip(request))


@router.post("/lots/{lot_id}/release-reservation", response_model=InventoryLotOut)
async def release_reservation(
    lot_id: int,
    body: LotReservationActionIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.release_reservation(db, actor, lot_id, body, client_ip(request))


@router.post("/lots/{lot_id}/consume-reserved", response_model=InventoryLotOut)
async def consume_reserved(
    lot_id: int,
    body: LotReservationActionIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.consume_reserved(db, actor, lot_id, body, client_ip(request))


@router.post("/issue-batch/{batch_id}", response_model=FefoOperationOut)
async def issue_batch_bom(
    batch_id: int,
    body: IssueBatchBomIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.issue_batch_bom(db, actor, batch_id, body, client_ip(request))


@router.get("/lots/{lot_id}/packaging", response_model=LotPackagingOut)
async def get_lot_packaging(
    lot_id: int,
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.get_lot_packaging(db, lot_id)


@router.post("/lots/{lot_id}/packaging", response_model=LotPackagingOut)
async def issue_lot_packaging(
    lot_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.issue_lot_packaging(db, actor, lot_id, client_ip(request))


@router.delete("/lots/{lot_id}/packaging", response_model=LotPackagingOut)
async def return_lot_packaging(
    lot_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.return_lot_packaging(db, actor, lot_id, client_ip(request))


@router.get("/lots/{lot_id}/cartons", response_model=LotCartonsOut)
async def get_lot_cartons(
    lot_id: int,
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await cartons.get_lot_cartons(db, lot_id)


@router.post("/lots/{lot_id}/cartons", response_model=LotCartonsOut)
async def create_lot_cartons(
    lot_id: int,
    body: LotCartonsCreateIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await cartons.create_lot_cartons(db, actor, lot_id, body.units_per_carton, client_ip(request))


@router.delete("/lots/{lot_id}/cartons", response_model=LotCartonsOut)
async def delete_lot_cartons(
    lot_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await cartons.delete_lot_cartons(db, actor, lot_id, client_ip(request))


@router.post("/lots/{lot_id}/cartons/sync", response_model=LotCartonsOut)
async def sync_lot_cartons(
    lot_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await cartons.sync_lot_cartons(db, actor, lot_id, client_ip(request))

