from datetime import datetime, timezone

import jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError, UnauthorizedError, UnprocessableError
from app.core.security import (
    create_access_token,
    create_mfa_token,
    create_refresh_token,
    decode_token,
    verify_password,
)
from app.core.totp import build_otpauth_uri, generate_totp_secret, verify_totp
from app.modules.audit.service import write_audit
from app.modules.auth.schemas import MeOut, MfaSetupOut
from app.modules.users.models import User
from app.modules.users.service import get_permission_codes, to_user_out


async def login(
    db: AsyncSession, email: str, password: str, ip: str | None
) -> tuple[str | None, str | None, str | None]:
    """Trả (access_token, refresh_token, mfa_token). Nếu user bật 2FA thì trả mfa_token."""
    user = await db.scalar(select(User).where(User.email == email))
    if not user or not user.is_active or not verify_password(password, user.password_hash):
        await write_audit(
            db,
            user_id=user.id if user else None,
            action="login_failed",
            entity="user",
            entity_id=email,
            ip=ip,
        )
        await db.commit()
        raise UnauthorizedError("Sai email hoặc mật khẩu")

    if user.mfa_enabled and user.mfa_secret:
        return None, None, create_mfa_token(user.id)

    user.last_login = datetime.now(timezone.utc)
    await write_audit(db, user_id=user.id, action="login", entity="user", entity_id=str(user.id), ip=ip)
    await db.commit()
    return create_access_token(user.id), create_refresh_token(user.id), None


async def verify_mfa_login(
    db: AsyncSession, mfa_token: str, code: str, ip: str | None
) -> tuple[str, str]:
    err = UnauthorizedError("Phiên xác thực 2FA đã hết hạn hoặc không hợp lệ")
    try:
        payload = decode_token(mfa_token)
    except jwt.PyJWTError:
        raise err
    if payload.get("type") != "mfa":
        raise err

    user = await db.scalar(select(User).where(User.id == int(payload["sub"])))
    if not user or not user.is_active or not user.mfa_enabled or not user.mfa_secret:
        raise err

    if not verify_totp(user.mfa_secret, code):
        await write_audit(
            db,
            user_id=user.id,
            action="login_mfa_failed",
            entity="user",
            entity_id=str(user.id),
            ip=ip,
        )
        await db.commit()
        raise UnprocessableError("Mã OTP 6 số không đúng hoặc đã hết hạn")

    user.last_login = datetime.now(timezone.utc)
    await write_audit(db, user_id=user.id, action="login_mfa", entity="user", entity_id=str(user.id), ip=ip)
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


async def setup_mfa(db: AsyncSession, user: User) -> MfaSetupOut:
    if user.mfa_enabled:
        raise ConflictError("Tài khoản đã bật 2FA. Hãy tắt 2FA trước khi tạo khóa mới")
    secret = generate_totp_secret()
    user.mfa_secret = secret
    await db.commit()
    return MfaSetupOut(secret=secret, otpauth_uri=build_otpauth_uri(secret, user.email))


async def enable_mfa(db: AsyncSession, user: User, code: str, ip: str | None) -> MeOut:
    if user.mfa_enabled:
        raise ConflictError("Tài khoản đã bật 2FA rồi")
    if not user.mfa_secret:
        raise UnprocessableError("Chưa khởi tạo khóa 2FA. Hãy bấm Tạo mã QR trước")
    if not verify_totp(user.mfa_secret, code):
        raise UnprocessableError("Mã OTP 6 số không đúng hoặc đã hết hạn")

    user.mfa_enabled = True
    await write_audit(
        db,
        user_id=user.id,
        action="enable_mfa",
        entity="user",
        entity_id=str(user.id),
        ip=ip,
    )
    await db.commit()
    await db.refresh(user)
    return await build_me(db, user)


async def disable_mfa(
    db: AsyncSession, user: User, password: str, code: str, ip: str | None
) -> MeOut:
    if not user.mfa_enabled or not user.mfa_secret:
        raise UnprocessableError("Tài khoản chưa bật 2FA")
    if not verify_password(password, user.password_hash):
        raise UnauthorizedError("Mật khẩu hiện tại không đúng")
    if not verify_totp(user.mfa_secret, code):
        raise UnprocessableError("Mã OTP 6 số không đúng hoặc đã hết hạn")

    user.mfa_enabled = False
    user.mfa_secret = None
    await write_audit(
        db,
        user_id=user.id,
        action="disable_mfa",
        entity="user",
        entity_id=str(user.id),
        ip=ip,
    )
    await db.commit()
    await db.refresh(user)
    return await build_me(db, user)


async def build_me(db: AsyncSession, user: User) -> MeOut:
    base = to_user_out(user)
    return MeOut(
        **base.model_dump(),
        mfa_enabled=bool(user.mfa_enabled),
        permissions=await get_permission_codes(db, user),
    )
