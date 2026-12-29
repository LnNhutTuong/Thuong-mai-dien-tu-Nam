from datetime import date

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ForbiddenError
from app.core.request import client_ip
from app.modules.attendance import service
from app.modules.attendance.schemas import (
    AssignmentIn,
    AssignmentOut,
    AssignResult,
    EmployeeBrief,
    MeOut,
    PunchIn,
    RecordIn,
    RecordOut,
    RecordUpdate,
    SettingsIn,
    SettingsOut,
)
from app.modules.auth.deps import get_current_user, require_permission
from app.modules.users.models import User

router = APIRouter(prefix="/attendance", tags=["attendance"])
M = "hr"


async def shift_manager(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> User:
    if not await service.can_manage(db, user):
        raise ForbiddenError("Chỉ quản lý trại được xếp ca và sửa công")
    return user


# Chấm công của chính mình: ai đăng nhập cũng dùng được (thủ kho, bán hàng cũng phải chấm công)
@router.get("/me", response_model=MeOut)
async def my_attendance(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await service.my_attendance(db, user)


@router.post("/me/check-in", response_model=RecordOut, status_code=201)
async def check_in(
    body: PunchIn,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await service.check_in(db, user, body, client_ip(request))


@router.post("/me/check-out", response_model=RecordOut)
async def check_out(
    body: PunchIn,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await service.check_out(db, user, body, client_ip(request))


@router.get("/schedule", response_model=list[AssignmentOut])
async def list_schedule(
    date_from: date,
    date_to: date,
    actor: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.list_schedule(db, actor, date_from, date_to)


@router.get("/records", response_model=list[RecordOut])
async def list_records(
    date_from: date,
    date_to: date,
    actor: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.list_records(db, actor, date_from, date_to)


@router.get("/employees", response_model=list[EmployeeBrief])
async def list_employees(_: User = Depends(shift_manager), db: AsyncSession = Depends(get_db)):
    return await service.list_employees(db)


@router.post("/assignments", response_model=AssignResult, status_code=201)
async def assign(
    body: AssignmentIn,
    request: Request,
    actor: User = Depends(shift_manager),
    db: AsyncSession = Depends(get_db),
):
    return await service.assign(db, actor, body, client_ip(request))


@router.delete("/assignments/{assignment_id}", status_code=204)
async def unassign(
    assignment_id: int,
    request: Request,
    actor: User = Depends(shift_manager),
    db: AsyncSession = Depends(get_db),
):
    await service.unassign(db, actor, assignment_id, client_ip(request))


@router.post("/records", response_model=RecordOut, status_code=201)
async def add_record(
    body: RecordIn,
    request: Request,
    actor: User = Depends(shift_manager),
    db: AsyncSession = Depends(get_db),
):
    return await service.add_record(db, actor, body, client_ip(request))


@router.put("/records/{record_id}", response_model=RecordOut)
async def update_record(
    record_id: int,
    body: RecordUpdate,
    request: Request,
    actor: User = Depends(shift_manager),
    db: AsyncSession = Depends(get_db),
):
    return await service.update_record(db, actor, record_id, body, client_ip(request))


@router.get("/settings", response_model=SettingsOut)
async def get_settings(
    request: Request, _: User = Depends(shift_manager), db: AsyncSession = Depends(get_db)
):
    return await service.get_settings(db, client_ip(request))


@router.put("/settings", response_model=SettingsOut)
async def update_settings(
    body: SettingsIn,
    request: Request,
    actor: User = Depends(shift_manager),
    db: AsyncSession = Depends(get_db),
):
    return await service.update_settings(db, actor, body, client_ip(request))


@router.post("/settings/rotate-qr", response_model=SettingsOut)
async def rotate_qr(
    request: Request, actor: User = Depends(shift_manager), db: AsyncSession = Depends(get_db)
):
    return await service.rotate_qr(db, actor, client_ip(request))
