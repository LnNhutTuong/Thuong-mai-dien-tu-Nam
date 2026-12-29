from datetime import date

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ForbiddenError
from app.core.request import client_ip
from app.modules.audit.service import write_audit
from app.modules.auth.deps import get_current_user, has_permission
from app.modules.dashboard import export, service
from app.modules.dashboard.schemas import DashboardOut
from app.modules.users.models import User

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

# phần của trang -> phân hệ phải có quyền
SECTIONS = {"revenue": "finance", "stock": "warehouse", "batches": "batch"}
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


async def _allowed(db: AsyncSession, user: User, action: str) -> dict[str, bool]:
    return {name: await has_permission(db, user, module, action) for name, module in SECTIONS.items()}


@router.get("", response_model=DashboardOut)
async def get_overview(
    date_from: date | None = None,
    date_to: date | None = None,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    see = await _allowed(db, user, "view")
    if not any(see.values()):
        raise ForbiddenError("Bạn không có quyền xem báo cáo")
    return await service.overview(
        db, date_from, date_to,
        see_revenue=see["revenue"], see_stock=see["stock"], see_batches=see["batches"],
        export_sections=[name for name, allowed in (await _allowed(db, user, "export")).items() if allowed],
    )


@router.get("/export")
async def export_overview(
    request: Request,
    date_from: date | None = None,
    date_to: date | None = None,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    can = await _allowed(db, user, "export")
    if not any(can.values()):
        raise ForbiddenError("Bạn không có quyền xuất báo cáo")
    start, end = service.resolve_range(date_from, date_to)
    content = export.build_workbook(
        start, end,
        revenue=await service.revenue(db, start, end) if can["revenue"] else None,
        top_products=await service.top_products(db, start, end, None) if can["revenue"] else [],
        stock=await service.stock(db, limit=None) if can["stock"] else None,
        harvest=await service.harvest(db, start, end) if can["batches"] else None,
        clean=await service.clean_rate(db, start, end, limit=None) if can["batches"] else None,
    )
    await write_audit(
        db, user_id=user.id, action="export_report", entity="dashboard", entity_id=f"{start}..{end}",
        after={"sections": [name for name, allowed in can.items() if allowed]}, ip=client_ip(request),
    )
    await db.commit()
    filename = f"bao-cao-{start:%Y%m%d}-{end:%Y%m%d}.xlsx"
    return Response(content, media_type=XLSX, headers={"Content-Disposition": f'attachment; filename="{filename}"'})
