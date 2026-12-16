import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import decode_token
from app.models import RolePermission, User

bearer = HTTPBearer(auto_error=False)


async def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer), db: AsyncSession = Depends(get_db)
) -> User:
    unauthorized = HTTPException(status.HTTP_401_UNAUTHORIZED, "Chưa đăng nhập hoặc token hết hạn")
    if not creds:
        raise unauthorized
    try:
        payload = decode_token(creds.credentials)
    except jwt.PyJWTError:
        raise unauthorized
    if payload.get("type") != "access":
        raise unauthorized
    user = await db.scalar(select(User).where(User.id == int(payload["sub"])))
    if not user or not user.is_active:
        raise unauthorized
    return user


def require_permission(module: str, action: str):
    """Dung: Depends(require_permission("warehouse", "create"))."""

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
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Bạn không có quyền thực hiện thao tác này")
        return user

    return checker
