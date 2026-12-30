import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ForbiddenError, UnauthorizedError
from app.core.security import decode_token
from app.modules.auth.policy import mfa_setup_required, session_passed_mfa, session_revoked
from app.modules.users.models import RolePermission, User

bearer = HTTPBearer(auto_error=False)


async def get_authenticated_user(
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
    if not user or not user.is_active or session_revoked(user, payload) or not session_passed_mfa(user, payload):
        raise UnauthorizedError(msg)
    return user


async def get_current_user(user: User = Depends(get_authenticated_user)) -> User:
    """Đã đăng nhập VÀ đã bật 2FA nếu vai trò bắt buộc. Dùng cho mọi API nghiệp vụ."""
    if mfa_setup_required(user):
        raise ForbiddenError("Tài khoản của bạn bắt buộc bật 2FA trước khi sử dụng hệ thống")
    return user


async def get_optional_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer), db: AsyncSession = Depends(get_db)
) -> User | None:
    """Trả về User (nhân viên ERP) nếu có Bearer token type='access' hợp lệ; trả None cho Guest hoặc Customer JWT."""
    if not creds:
        return None
    try:
        user = await get_authenticated_user(creds, db)
    except UnauthorizedError:
        return None
    # Chưa bật 2FA bắt buộc thì chỉ được coi như khách vãng lai
    return None if mfa_setup_required(user) else user


async def has_permission(db: AsyncSession, user: User, module: str, action: str) -> bool:
    if user.role.code == "super_admin":
        return True
    return await db.scalar(
        select(RolePermission.id).where(
            RolePermission.role_id == user.role_id,
            RolePermission.module == module,
            RolePermission.action == action,
        )
    ) is not None


def require_permission(module: str, action: str):
    """Dùng: Depends(require_permission("warehouse", "create"))."""

    async def checker(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> User:
        if not await has_permission(db, user, module, action):
            raise ForbiddenError("Bạn không có quyền thực hiện thao tác này")
        return user

    return checker
