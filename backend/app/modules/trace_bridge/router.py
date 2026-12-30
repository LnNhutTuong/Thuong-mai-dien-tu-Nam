from fastapi import APIRouter, Depends, Header, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ForbiddenError
from app.core.request import client_ip
from app.modules.auth.deps import get_current_user, has_permission, require_permission
from app.modules.trace_bridge import service
from app.modules.trace_bridge.schemas import (
    NbcSimulateIn,
    NbcStatusIn,
    TraceBatchOut,
    TraceListOut,
    TraceProfileOut,
)
from app.modules.users.models import User

router = APIRouter(prefix="/erp/trace", tags=["trace-bridge"])
viewer = require_permission("trace", "view")


async def _may_send(db: AsyncSession, user: User) -> bool:
    """Người chốt lô (sửa lô sản xuất) hoặc người được sửa dữ liệu truy xuất."""
    return (await has_permission(db, user, "trace", "update")
            or await has_permission(db, user, "batch", "update"))


async def sender(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> User:
    if not await _may_send(db, user):
        raise ForbiddenError("Chỉ quản lý trại được gửi hồ sơ lô sang Dự án 3")
    return user


def webhook_key(x_trace_key: str | None = Header(default=None)) -> None:
    service.check_webhook_key(x_trace_key)


@router.get("/batches", response_model=TraceListOut)
async def list_batches(user: User = Depends(viewer), db: AsyncSession = Depends(get_db)):
    return await service.list_batches(db, await _may_send(db, user))


@router.get("/batches/{batch_id}/profile", response_model=TraceProfileOut)
async def get_profile(batch_id: int, _: User = Depends(viewer), db: AsyncSession = Depends(get_db)):
    return await service.get_profile(db, batch_id)


@router.post("/batches/{batch_id}/send", response_model=TraceBatchOut)
async def send_batch(
    batch_id: int, request: Request, actor: User = Depends(sender), db: AsyncSession = Depends(get_db)
):
    return await service.send_batch(db, actor, batch_id, client_ip(request))


@router.post("/batches/{batch_id}/simulate-nbc", response_model=TraceBatchOut)
async def simulate_nbc_status(
    batch_id: int, body: NbcSimulateIn, request: Request,
    actor: User = Depends(sender), db: AsyncSession = Depends(get_db),
):
    return await service.simulate_nbc_status(db, actor, batch_id, body.status, client_ip(request))


# Dự án 3 không đăng nhập: xác thực bằng khóa trong header
@router.post("/nbc-status", status_code=204, dependencies=[Depends(webhook_key)])
async def receive_nbc_status(body: NbcStatusIn, request: Request, db: AsyncSession = Depends(get_db)):
    await service.receive_nbc_status(db, body, client_ip(request))
