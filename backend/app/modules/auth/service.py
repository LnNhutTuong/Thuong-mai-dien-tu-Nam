import hashlib
from datetime import datetime, timezone

import jwt
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import ConflictError, ForbiddenError, UnauthorizedError, UnprocessableError
from app.core.security import (
    create_access_token,
    create_mfa_token,
    create_refresh_token,
    decode_token,
    mfa_fingerprint,
    verify_password,
)
from app.core.totp import build_otpauth_uri, generate_totp_secret, verify_totp
from app.modules.audit.service import write_audit
from app.modules.auth import throttle
from app.modules.auth.models import RevokedToken
from app.modules.auth.policy import (
    mfa_required_for_role,
    mfa_setup_required,
    session_passed_mfa,
    session_revoked,
)
from app.modules.auth.schemas import MeOut, MfaSetupOut
from app.modules.users.models import User
from app.modules.users.service import get_permission_codes, to_user_out


async def login(
    db: AsyncSession, email: str, password: str, ip: str | None
) -> tuple[str | None, str | None, str | None]:
    """Trả (access_token, refresh_token, mfa_token). Nếu user bật 2FA thì trả mfa_token."""
    # Đếm theo (email, IP) để người lạ không khóa được chủ tài khoản chỉ bằng vài lần sai,
    # kèm trần cao hơn theo email để đổi IP cũng không dò được mãi
    key = f"login:{email.lower()}|{ip or ''}"
    account_key = f"account:{email.lower()}"
    attempts = await throttle.ensure_allowed(db, key)
    account_attempts = await throttle.ensure_allowed(db, account_key)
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
        await throttle.record_failure(db, key, attempts)
        await throttle.record_failure(
            db, account_key, account_attempts, limit=settings.login_max_failures_per_account
        )
        await db.commit()
        raise UnauthorizedError("Sai email hoặc mật khẩu")

    await throttle.clear(db, attempts)
    if user.mfa_enabled and user.mfa_secret:
        await db.commit()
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
    if not user or not user.is_active or session_revoked(user, payload) or not user.mfa_enabled or not user.mfa_secret:
        raise err

    key = f"mfa:{user.id}"
    attempts = await throttle.ensure_allowed(db, key)
    if not verify_totp(user.mfa_secret, code):
        await write_audit(
            db,
            user_id=user.id,
            action="login_mfa_failed",
            entity="user",
            entity_id=str(user.id),
            ip=ip,
        )
        await throttle.record_failure(db, key, attempts)
        await db.commit()
        raise UnprocessableError("Mã OTP 6 số không đúng hoặc đã hết hạn")

    await throttle.clear(db, attempts)
    user.last_login = datetime.now(timezone.utc)
    await write_audit(db, user_id=user.id, action="login_mfa", entity="user", entity_id=str(user.id), ip=ip)
    await db.commit()
    mfa = mfa_fingerprint(user.mfa_secret)
    return create_access_token(user.id, mfa), create_refresh_token(user.id, mfa)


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
    if await db.get(RevokedToken, _token_id(refresh_token, payload)) is not None:
        raise err
    user = await db.scalar(select(User).where(User.id == int(payload["sub"])))
    if not user or not user.is_active or session_revoked(user, payload) or not session_passed_mfa(user, payload):
        raise err
    return create_access_token(user.id, payload.get("mfa"))


def _token_id(token: str, payload: dict) -> str:
    # Token cấp trước bản này chưa có jti -> dùng hash của chính token
    return payload.get("jti") or hashlib.sha256(token.encode()).hexdigest()


async def logout(db: AsyncSession, refresh_token: str | None) -> None:
    """Thu hồi refresh token để bản sao của cookie không dùng lại được."""
    if not refresh_token:
        return
    try:
        payload = decode_token(refresh_token)
    except jwt.PyJWTError:
        return
    if payload.get("type") != "refresh":
        return
    token_id = _token_id(refresh_token, payload)
    await db.execute(delete(RevokedToken).where(RevokedToken.expires_at < datetime.now(timezone.utc)))
    if await db.get(RevokedToken, token_id) is None:
        db.add(RevokedToken(
            token_id=token_id,
            expires_at=datetime.fromtimestamp(payload["exp"], tz=timezone.utc),
        ))
    try:
        await db.commit()
    except IntegrityError:  # hai yêu cầu đăng xuất cùng lúc
        await db.rollback()


async def setup_mfa(db: AsyncSession, user: User) -> MfaSetupOut:
    if user.mfa_enabled:
        raise ConflictError("Tài khoản đã bật 2FA. Hãy tắt 2FA trước khi tạo khóa mới")
    secret = generate_totp_secret()
    user.mfa_secret = secret
    await db.commit()
    return MfaSetupOut(secret=secret, otpauth_uri=build_otpauth_uri(secret, user.email))


async def enable_mfa(
    db: AsyncSession, user: User, code: str, ip: str | None
) -> tuple[MeOut, str]:
    """Trả thêm refresh token mới: phiên vừa nhập OTP được giữ, mọi phiên cũ phải đăng nhập lại."""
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
    refresh = create_refresh_token(user.id, mfa_fingerprint(user.mfa_secret))
    return await build_me(db, user), refresh


async def disable_mfa(
    db: AsyncSession, user: User, password: str, code: str, ip: str | None
) -> MeOut:
    if not user.mfa_enabled or not user.mfa_secret:
        raise UnprocessableError("Tài khoản chưa bật 2FA")
    if mfa_required_for_role(user):
        raise ForbiddenError("Tài khoản Super Admin và Kế toán bắt buộc bật 2FA, không thể tắt")
    key = f"mfa:{user.id}"
    attempts = await throttle.ensure_allowed(db, key)
    error: Exception | None = None
    if not verify_password(password, user.password_hash):
        error = UnprocessableError("Mật khẩu hiện tại không đúng")
    elif not verify_totp(user.mfa_secret, code):
        error = UnprocessableError("Mã OTP 6 số không đúng hoặc đã hết hạn")
    if error:
        await throttle.record_failure(db, key, attempts)
        await db.commit()
        raise error
    await throttle.clear(db, attempts)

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
        mfa_setup_required=mfa_setup_required(user),
        permissions=await get_permission_codes(db, user),
    )
