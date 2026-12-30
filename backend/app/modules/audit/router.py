from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.modules.audit import reader
from app.modules.audit.schemas import AuditFilters, AuditPage, ChainCheck
from app.modules.users.models import User
from app.modules.users.router import super_admin

# chỉ có GET: nhật ký không sửa, không xóa được từ web
router = APIRouter(prefix="/audit-logs", tags=["audit"])


@router.get("", response_model=AuditPage)
async def list_logs(
    date_from: date | None = Query(default=None, gt=date(1, 1, 1)),
    date_to: date | None = Query(default=None, lt=date(9999, 12, 31)),
    user_id: int | None = Query(default=None, gt=0),
    action: str | None = Query(default=None, max_length=100),
    page: int = Query(default=1, ge=1, le=100_000),
    page_size: int = Query(default=50, ge=1, le=100),
    _: User = Depends(super_admin),
    db: AsyncSession = Depends(get_db),
):
    return await reader.list_logs(db, date_from=date_from, date_to=date_to, user_id=user_id,
                                  action=action, page=page, page_size=page_size)


@router.get("/filters", response_model=AuditFilters)
async def filters(_: User = Depends(super_admin), db: AsyncSession = Depends(get_db)):
    return await reader.filters(db)


@router.get("/verify", response_model=ChainCheck)
async def verify(_: User = Depends(super_admin), db: AsyncSession = Depends(get_db)):
    return await reader.check_chain(db)
