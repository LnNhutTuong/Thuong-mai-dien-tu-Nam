from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.request import client_ip
from app.modules.auth.deps import require_permission
from app.modules.climate import service
from app.modules.climate.schemas import BatchClimateOut, StageTargetOut, TargetValues
from app.modules.users.models import User

router = APIRouter(prefix="/climate", tags=["climate"])


@router.get("/targets", response_model=list[StageTargetOut])
async def list_targets(_: User = Depends(require_permission("batch", "view")), db: AsyncSession = Depends(get_db)):
    return await service.list_targets(db)


@router.put("/targets/{stage}", response_model=StageTargetOut)
async def set_target(
    stage: str, body: TargetValues, request: Request,
    actor: User = Depends(require_permission("batch", "update")), db: AsyncSession = Depends(get_db),
):
    return await service.set_target(db, actor, stage, body, client_ip(request))


@router.get("/batches/{batch_id}", response_model=BatchClimateOut)
async def batch_climate(
    batch_id: int, _: User = Depends(require_permission("batch", "view")), db: AsyncSession = Depends(get_db)
):
    return await service.batch_climate(db, batch_id)


@router.post("/batches/{batch_id}/resend", response_model=BatchClimateOut)
async def resend(
    batch_id: int, request: Request,
    actor: User = Depends(require_permission("batch", "update")), db: AsyncSession = Depends(get_db),
):
    return await service.resend(db, actor, batch_id, client_ip(request))
