from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.request import client_ip
from app.modules.auth.deps import require_permission
from app.modules.hr import service
from app.modules.hr.schemas import AccountOptionOut, CertificateIn, EmployeeIn, EmployeeOut
from app.modules.users.models import User
from app.modules.users.router import super_admin

router = APIRouter(prefix="/hr", tags=["hr"])
M = "hr"


@router.get("/employees", response_model=list[EmployeeOut])
async def list_employees(
    actor: User = Depends(require_permission(M, "view")), db: AsyncSession = Depends(get_db)
):
    return await service.list_employees(db, actor)


@router.get("/account-options", response_model=list[AccountOptionOut])
async def list_account_options(
    _: User = Depends(super_admin), db: AsyncSession = Depends(get_db)
):
    return await service.list_account_options(db)


@router.get("/employees/{employee_id}", response_model=EmployeeOut)
async def get_employee(
    employee_id: int,
    actor: User = Depends(require_permission(M, "view")),
    db: AsyncSession = Depends(get_db),
):
    return await service.get_employee(db, actor, employee_id)


@router.post("/employees", response_model=EmployeeOut, status_code=201)
async def create_employee(
    body: EmployeeIn,
    request: Request,
    actor: User = Depends(require_permission(M, "create")),
    db: AsyncSession = Depends(get_db),
):
    return await service.create_employee(db, actor, body, client_ip(request))


@router.put("/employees/{employee_id}", response_model=EmployeeOut)
async def update_employee(
    employee_id: int,
    body: EmployeeIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.update_employee(db, actor, employee_id, body, client_ip(request))


@router.delete("/employees/{employee_id}", status_code=204)
async def delete_employee(
    employee_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "delete")),
    db: AsyncSession = Depends(get_db),
):
    await service.delete_employee(db, actor, employee_id, client_ip(request))


@router.post("/employees/{employee_id}/certificates", response_model=EmployeeOut, status_code=201)
async def add_certificate(
    employee_id: int,
    body: CertificateIn,
    request: Request,
    actor: User = Depends(require_permission(M, "create")),
    db: AsyncSession = Depends(get_db),
):
    return await service.add_certificate(db, actor, employee_id, body, client_ip(request))


@router.put("/certificates/{certificate_id}", response_model=EmployeeOut)
async def update_certificate(
    certificate_id: int,
    body: CertificateIn,
    request: Request,
    actor: User = Depends(require_permission(M, "update")),
    db: AsyncSession = Depends(get_db),
):
    return await service.update_certificate(db, actor, certificate_id, body, client_ip(request))


@router.delete("/certificates/{certificate_id}", response_model=EmployeeOut)
async def delete_certificate(
    certificate_id: int,
    request: Request,
    actor: User = Depends(require_permission(M, "delete")),
    db: AsyncSession = Depends(get_db),
):
    return await service.delete_certificate(db, actor, certificate_id, client_ip(request))
