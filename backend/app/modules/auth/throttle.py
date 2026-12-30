"""Chống dò mật khẩu/OTP: sai quá nhiều lần thì khóa tạm."""
import math
from datetime import datetime, timedelta, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import TooManyRequestsError
from app.core.locks import AUTH_THROTTLE, xact_lock
from app.modules.auth.models import AuthThrottle


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


async def ensure_allowed(db: AsyncSession, key: str) -> AuthThrottle | None:
    """Gọi trước khi kiểm tra mật khẩu/OTP.

    Giữ khóa theo key tới khi commit, nên nhiều yêu cầu gửi cùng lúc cũng bị đếm lần lượt.
    """
    await xact_lock(db, AUTH_THROTTLE, key)
    row = await db.get(AuthThrottle, key, populate_existing=True)
    if row and row.locked_until:
        remaining = (_aware(row.locked_until) - datetime.now(timezone.utc)).total_seconds()
        if remaining > 0:
            raise TooManyRequestsError(
                f"Nhập sai quá nhiều lần. Vui lòng thử lại sau {math.ceil(remaining / 60)} phút"
            )
    return row


async def record_failure(
    db: AsyncSession, key: str, row: AuthThrottle | None, *, limit: int | None = None
) -> None:
    now = datetime.now(timezone.utc)
    window = timedelta(minutes=settings.login_lock_minutes)
    if row is None:
        row = AuthThrottle(key=key, failures=0, updated_at=now)
        db.add(row)
    elif row.locked_until or now - _aware(row.updated_at) > window:
        # Hết thời gian khóa hoặc lần sai trước đã lâu: đếm lại từ đầu
        row.failures, row.locked_until = 0, None
    row.failures += 1
    row.updated_at = now
    if row.failures >= (limit or settings.login_max_failures):
        row.locked_until = now + window


async def clear(db: AsyncSession, row: AuthThrottle | None) -> None:
    if row is not None:
        await db.delete(row)
