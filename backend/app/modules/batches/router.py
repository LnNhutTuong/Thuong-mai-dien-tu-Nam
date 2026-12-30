from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.request import client_ip
from app.modules.auth.deps import require_permission
from app.modules.batches import service
from app.modules.batches.schemas import (
    BatchAdvanceIn,
    BatchCreateIn,
    BatchDiscardIn,
    BatchDiscardPhotoOut,
    BatchDryingRunIn,
    BatchHarvestIn,
    BatchFormOptionsOut,
    BatchUpdateIn,
    FormulaProductOut,
    ProductionBatchOut,
    SubstrateFormulaIn,
    SubstrateFormulaOut,
)
from app.modules.climate import service as climate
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


@router.get("/form-options", response_model=BatchFormOptionsOut)
async def get_batch_form_options(
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.get_batch_form_options(db)


@router.get("", response_model=list[ProductionBatchOut])
async def list_batches(
    status: str | None = None,
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.list_batches(db, status=status)


@router.get("/{batch_id}", response_model=ProductionBatchOut)
async def get_batch(
    batch_id: int,
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.get_batch(db, batch_id)


@router.post("", response_model=ProductionBatchOut, status_code=201)
async def create_batch(
    body: BatchCreateIn,
    request: Request,
    actor: User = Depends(require_permission(M, "create")),
    db: AsyncSession = Depends(get_db),
):
    return await service.create_batch(db, actor, body, client_ip(request))


@router.put("/{batch_id}", response_model=ProductionBatchOut)
async def update_batch(
    batch_id: int,
    body: BatchUpdateIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.update_batch(db, actor, batch_id, body, client_ip(request))


@router.post("/{batch_id}/advance", response_model=ProductionBatchOut)
async def advance_batch_stage(
    batch_id: int,
    body: BatchAdvanceIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    result = await service.advance_batch_stage(db, actor, batch_id, body, client_ip(request))
    await climate.sync_after_stage_change(db, actor, batch_id, client_ip(request))
    return result


@router.post("/{batch_id}/discards", response_model=ProductionBatchOut, status_code=201)
async def record_discard(
    batch_id: int,
    body: BatchDiscardIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.record_discard(db, actor, batch_id, body, client_ip(request))


@router.get("/discards/{discard_id}/photo", response_model=BatchDiscardPhotoOut)
async def get_discard_photo(
    discard_id: int,
    _: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.get_discard_photo(db, discard_id)


@router.delete("/discards/{discard_id}", response_model=ProductionBatchOut)
async def delete_discard(
    discard_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "delete")),
    db: AsyncSession = Depends(get_db),
):
    return await service.delete_discard(db, actor, discard_id, client_ip(request))


@router.delete("/stage-logs/{log_id}/rejected-bags", response_model=ProductionBatchOut)
async def revert_stage_rejection(
    log_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "delete")),
    db: AsyncSession = Depends(get_db),
):
    return await service.revert_stage_rejection(db, actor, log_id, client_ip(request))


@router.post("/{batch_id}/harvests", response_model=ProductionBatchOut, status_code=201)
async def record_harvest(
    batch_id: int,
    body: BatchHarvestIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.record_harvest(db, actor, batch_id, body, client_ip(request))


@router.delete("/harvests/{harvest_id}", response_model=ProductionBatchOut)
async def delete_harvest(
    harvest_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "delete")),
    db: AsyncSession = Depends(get_db),
):
    return await service.delete_harvest(db, actor, harvest_id, client_ip(request))


@router.post("/{batch_id}/drying-runs", response_model=ProductionBatchOut, status_code=201)
async def record_drying_run(
    batch_id: int,
    body: BatchDryingRunIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.record_drying_run(db, actor, batch_id, body, client_ip(request))


@router.delete("/drying-runs/{run_id}", response_model=ProductionBatchOut)
async def delete_drying_run(
    run_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "delete")),
    db: AsyncSession = Depends(get_db),
):
    return await service.delete_drying_run(db, actor, run_id, client_ip(request))


@router.delete("/{batch_id}", status_code=204)
async def delete_batch(
    batch_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "delete")),
    db: AsyncSession = Depends(get_db),
):
    await service.delete_batch(db, actor, batch_id, client_ip(request))
