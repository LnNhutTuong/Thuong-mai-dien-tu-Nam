from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.request import client_ip
from app.modules.auth.deps import require_permission
from app.modules.users.models import User
from app.modules.warehouses import service
from app.modules.warehouses.schemas import BinIn, BinOut, WarehouseIn, WarehouseOut

router = APIRouter(prefix="/warehouses", tags=["warehouses"])
M = "warehouse"  # tên module trong bảng quyền


@router.get("", response_model=list[WarehouseOut])
async def list_warehouses(_: User = Depends(require_permission(M, "view")), db: AsyncSession = Depends(get_db)):
    return await service.list_warehouses(db)


@router.post("", response_model=WarehouseOut, status_code=201)
async def create_warehouse(body: WarehouseIn, request: Request,
                           actor: User = Depends(require_permission(M, "create")),
                           db: AsyncSession = Depends(get_db)):
    return await service.create_warehouse(db, actor, body, client_ip(request))


@router.put("/{warehouse_id}", response_model=WarehouseOut)
async def update_warehouse(warehouse_id: int, body: WarehouseIn, request: Request,
                           actor: User = Depends(require_permission(M, "update")),
                           db: AsyncSession = Depends(get_db)):
    return await service.update_warehouse(db, actor, warehouse_id, body, client_ip(request))


@router.delete("/{warehouse_id}", status_code=204)
async def delete_warehouse(warehouse_id: int, request: Request,
                           actor: User = Depends(require_permission(M, "delete")),
                           db: AsyncSession = Depends(get_db)):
    await service.delete_warehouse(db, actor, warehouse_id, client_ip(request))


@router.get("/{warehouse_id}/bins", response_model=list[BinOut])
async def list_bins(warehouse_id: int, _: User = Depends(require_permission(M, "view")),
                    db: AsyncSession = Depends(get_db)):
    return await service.list_bins(db, warehouse_id)


@router.post("/{warehouse_id}/bins", response_model=BinOut, status_code=201)
async def create_bin(warehouse_id: int, body: BinIn, request: Request,
                     actor: User = Depends(require_permission(M, "create")),
                     db: AsyncSession = Depends(get_db)):
    return await service.create_bin(db, actor, warehouse_id, body, client_ip(request))


@router.put("/{warehouse_id}/bins/{bin_id}", response_model=BinOut)
async def update_bin(warehouse_id: int, bin_id: int, body: BinIn, request: Request,
                     actor: User = Depends(require_permission(M, "update")),
                     db: AsyncSession = Depends(get_db)):
    return await service.update_bin(db, actor, warehouse_id, bin_id, body, client_ip(request))


@router.delete("/{warehouse_id}/bins/{bin_id}", status_code=204)
async def delete_bin(warehouse_id: int, bin_id: int, request: Request,
                     actor: User = Depends(require_permission(M, "delete")),
                     db: AsyncSession = Depends(get_db)):
    await service.delete_bin(db, actor, warehouse_id, bin_id, client_ip(request))
