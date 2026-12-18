from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.request import client_ip
from app.modules.auth.deps import require_permission
from app.modules.batches import service
from app.modules.batches.schemas import FormulaProductOut, SubstrateFormulaIn, SubstrateFormulaOut
from app.modules.users.models import User

router = APIRouter(prefix="/batches", tags=["batches"])
M = "batch"


@router.get("/formula-products", response_model=list[FormulaProductOut])
async def list_formula_products(
    _: User = Depends(require_permission(M, "view")), db: AsyncSession = Depends(get_db)
):
    return await service.list_formula_products(db)


@router.get("/formulas", response_model=list[SubstrateFormulaOut])
async def list_formulas(
    _: User = Depends(require_permission(M, "view")), db: AsyncSession = Depends(get_db)
):
    return await service.list_formulas(db)


@router.get("/formulas/{formula_id}", response_model=SubstrateFormulaOut)
async def get_formula(
    formula_id: int,
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.get_formula(db, formula_id)


@router.post("/formulas", response_model=SubstrateFormulaOut, status_code=201)
async def create_formula(
    body: SubstrateFormulaIn,
    request: Request,
    actor: User = Depends(require_permission(M, "create")),
    db: AsyncSession = Depends(get_db),
):
    return await service.create_formula(db, actor, body, client_ip(request))


@router.put("/formulas/{formula_id}", response_model=SubstrateFormulaOut)
async def update_formula(
    formula_id: int,
    body: SubstrateFormulaIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.update_formula(db, actor, formula_id, body, client_ip(request))


@router.delete("/formulas/{formula_id}", status_code=204)
async def delete_formula(
    formula_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "delete")),
    db: AsyncSession = Depends(get_db),
):
    await service.delete_formula(db, actor, formula_id, client_ip(request))
