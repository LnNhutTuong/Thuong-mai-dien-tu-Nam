import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ForbiddenError, UnauthorizedError
from app.core.security import decode_token
from app.modules.users.models import RolePermission, User

bearer = HTTPBearer(auto_error=False)


async def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer), db: AsyncSession = Depends(get_db)
) -> User:
    msg = "Chưa đăng nhập hoặc token hết hạn"
    if not creds:
        raise UnauthorizedError(msg)
    try:
        payload = decode_token(creds.credentials)
    except jwt.PyJWTError:
        raise UnauthorizedError(msg)
    if payload.get("type") != "access":
        raise UnauthorizedError(msg)
    user = await db.scalar(select(User).where(User.id == int(payload["sub"])))
    if not user or not user.is_active:
        raise UnauthorizedError(msg)
    return user


async def get_optional_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer), db: AsyncSession = Depends(get_db)
) -> User | None:
    """Trả về User (nhân viên ERP) nếu có Bearer token type='access' hợp lệ; trả None cho Guest hoặc Customer JWT."""
    if not creds:
        return None
    try:
        payload = decode_token(creds.credentials)
    except jwt.PyJWTError:
        return None
    if payload.get("type") != "access":
        return None
    user = await db.scalar(select(User).where(User.id == int(payload["sub"])))
    if not user or not user.is_active:
        return None
    return user


def require_permission(module: str, action: str):
    """Dùng: Depends(require_permission("warehouse", "create"))."""

    async def checker(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> User:
        if user.role.code == "super_admin":
            return user
        ok = await db.scalar(
            select(RolePermission.id).where(
                RolePermission.role_id == user.role_id,
                RolePermission.module == module,
                RolePermission.action == action,
            )
        )
        if not ok:
            raise ForbiddenError("Bạn không có quyền thực hiện thao tác này")
        return user

    return checker
