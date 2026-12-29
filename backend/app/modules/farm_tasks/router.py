from typing import Literal

from fastapi import APIRouter, Depends, Header, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ForbiddenError
from app.core.request import client_ip
from app.modules.auth.deps import require_permission
from app.modules.farm_tasks import service
from app.modules.farm_tasks.schemas import (
    AlertIn,
    AlertResult,
    AssigneeOut,
    AssignIn,
    CloseIn,
    TaskListOut,
    TaskOut,
)
from app.modules.users.models import User

router = APIRouter(tags=["farm-tasks"])
viewer = require_permission("hr", "view")


async def task_manager(user: User = Depends(viewer), db: AsyncSession = Depends(get_db)) -> User:
    if not await service.can_manage(db, user):
        raise ForbiddenError("Chỉ quản lý trại được giao việc và hủy phiếu")
    return user


def webhook_key(x_iot_key: str | None = Header(default=None)) -> None:
    # Là dependency nên chạy trước khi soát dữ liệu: khóa sai thì không lộ mẫu dữ liệu
    service.check_webhook_key(x_iot_key)


# Máy gửi (ThingsBoard, camera AI) không đăng nhập: xác thực bằng khóa trong header (SRS 5.3)
@router.post("/erp/iot-alerts/webhook", response_model=AlertResult, status_code=201,
             dependencies=[Depends(webhook_key)])
async def iot_alert_webhook(
    body: AlertIn,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    result = await service.ingest(db, body, body.source, client_ip(request))
    if not result.created:
        response.status_code = 200
    return result


@router.get("/farm-tasks", response_model=TaskListOut)
async def list_tasks(
    state: Literal["active", "closed"] = "active",
    actor: User = Depends(viewer),
    db: AsyncSession = Depends(get_db),
):
    return await service.list_tasks(db, actor, state)


@router.get("/farm-tasks/assignees", response_model=list[AssigneeOut])
async def list_assignees(_: User = Depends(task_manager), db: AsyncSession = Depends(get_db)):
    return await service.list_assignees(db)


@router.post("/farm-tasks/simulate", response_model=AlertResult, status_code=201)
async def simulate_alert(
    body: AlertIn,
    request: Request,
    response: Response,
    actor: User = Depends(task_manager),
    db: AsyncSession = Depends(get_db),
):
    result = await service.simulate(db, actor, body, client_ip(request))
    if not result.created:
        response.status_code = 200
    return result


@router.post("/farm-tasks/{task_id}/start", response_model=TaskOut)
async def start_task(
    task_id: int, request: Request, actor: User = Depends(viewer), db: AsyncSession = Depends(get_db)
):
    return await service.start(db, actor, task_id, client_ip(request))


@router.post("/farm-tasks/{task_id}/complete", response_model=TaskOut)
async def complete_task(
    task_id: int,
    body: CloseIn,
    request: Request,
    actor: User = Depends(viewer),
    db: AsyncSession = Depends(get_db),
):
    return await service.complete(db, actor, task_id, body.note, client_ip(request))


@router.post("/farm-tasks/{task_id}/assign", response_model=TaskOut)
async def assign_task(
    task_id: int,
    body: AssignIn,
    request: Request,
    actor: User = Depends(task_manager),
    db: AsyncSession = Depends(get_db),
):
    return await service.assign(db, actor, task_id, body.employee_id, client_ip(request))


@router.post("/farm-tasks/{task_id}/cancel", response_model=TaskOut)
async def cancel_task(
    task_id: int,
    body: CloseIn,
    request: Request,
    actor: User = Depends(task_manager),
    db: AsyncSession = Depends(get_db),
):
    return await service.cancel(db, actor, task_id, body.note, client_ip(request))
