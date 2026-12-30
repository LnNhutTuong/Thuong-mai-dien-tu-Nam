from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ForbiddenError
from app.core.request import client_ip
from app.modules.auth.deps import get_current_user, require_permission
from app.modules.users import service
from app.modules.users.models import User
from app.modules.users.schemas import (
    AccountOut,
    EmployeeOption,
    PasswordReset,
    RoleMatrixOut,
    RolePermissionsIn,
    UserCreate,
    UserOut,
    UserUpdate,
)

router = APIRouter(prefix="/users", tags=["users"])


async def super_admin(user: User = Depends(get_current_user)) -> User:
    # Không dựa vào ma trận quyền: ai được cấp quyền "hr" cũng không tự tạo được tài khoản quản trị
    if user.role.code != service.SUPER_ADMIN:
        raise ForbiddenError("Chỉ Super Admin được quản lý tài khoản và phân quyền")
    return user


@router.get("", response_model=list[AccountOut])
async def list_users(
    viewer: User = Depends(require_permission("hr", "view")), db: AsyncSession = Depends(get_db)
):
    return await service.list_users(db, viewer)


@router.post("", response_model=UserOut, status_code=201)
async def create_user(
    body: UserCreate, request: Request,
    actor: User = Depends(super_admin), db: AsyncSession = Depends(get_db),
):
    return await service.create_user(db, actor, body, client_ip(request))


@router.get("/employee-options", response_model=list[EmployeeOption])
async def employee_options(_: User = Depends(super_admin), db: AsyncSession = Depends(get_db)):
    return await service.employee_options(db)


@router.get("/roles", response_model=RoleMatrixOut)
async def role_matrix(_: User = Depends(super_admin), db: AsyncSession = Depends(get_db)):
    return await service.role_matrix(db)


@router.put("/roles/{role_code}", response_model=RoleMatrixOut)
async def set_role_permissions(
    role_code: str, body: RolePermissionsIn, request: Request,
    actor: User = Depends(super_admin), db: AsyncSession = Depends(get_db),
):
    return await service.set_role_permissions(db, actor, role_code, body.permissions, client_ip(request))


@router.patch("/{user_id}", response_model=AccountOut)
async def update_user(
    user_id: int, body: UserUpdate, request: Request,
    actor: User = Depends(super_admin), db: AsyncSession = Depends(get_db),
):
    return await service.update_user(db, actor, user_id, body, client_ip(request))


@router.post("/{user_id}/password", status_code=204)
async def reset_password(
    user_id: int, body: PasswordReset, request: Request,
    actor: User = Depends(super_admin), db: AsyncSession = Depends(get_db),
):
    await service.reset_password(db, actor, user_id, body.password, client_ip(request))
