from datetime import datetime, timezone

import jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import UnauthorizedError
from app.core.security import (
    create_access_token, create_refresh_token, decode_token, verify_password,
)
from app.modules.audit.service import write_audit
from app.modules.auth.schemas import MeOut
from app.modules.users.models import User
from app.modules.users.service import get_permission_codes, to_user_out


async def login(db: AsyncSession, email: str, password: str, ip: str | None) -> tuple[str, str]:
    """Trả (access_token, refresh_token). Sai thông tin -> UnauthorizedError."""
    user = await db.scalar(select(User).where(User.email == email))
    if not user or not user.is_active or not verify_password(password, user.password_hash):
        await write_audit(db, user_id=user.id if user else None, action="login_failed",
                          entity="user", entity_id=email, ip=ip)
        await db.commit()
        raise UnauthorizedError("Sai email hoặc mật khẩu")
    user.last_login = datetime.now(timezone.utc)
    await write_audit(db, user_id=user.id, action="login", entity="user", entity_id=str(user.id), ip=ip)
    await db.commit()
    return create_access_token(user.id), create_refresh_token(user.id)


async def refresh_access_token(db: AsyncSession, refresh_token: str | None) -> str:
    err = UnauthorizedError("Phiên đăng nhập đã hết hạn")
    if not refresh_token:
        raise err
    try:
        payload = decode_token(refresh_token)
    except jwt.PyJWTError:
        raise err
    if payload.get("type") != "refresh":
        raise err
    user = await db.scalar(select(User).where(User.id == int(payload["sub"])))
    if not user or not user.is_active:
        raise err
    return create_access_token(user.id)


async def build_me(db: AsyncSession, user: User) -> MeOut:
    base = to_user_out(user)
    return MeOut(**base.model_dump(), permissions=await get_permission_codes(db, user))
