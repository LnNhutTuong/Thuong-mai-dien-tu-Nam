"""Đặt lại 2FA cho tài khoản mất thiết bị xác thực. Chỉ chạy được trên máy chủ:

    python -m app.reset_mfa admin@example.com
"""
import asyncio
import sys

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

import app.db_models  # noqa: F401  (nạp đủ model cho quan hệ)
from app.core.database import SessionLocal
from app.modules.audit.service import write_audit
from app.modules.auth.models import AuthThrottle
from app.modules.users.models import User


async def reset_mfa(db: AsyncSession, email: str) -> bool:
    user = await db.scalar(select(User).where(func.lower(User.email) == email.strip().lower()))
    if not user:
        return False
    user.mfa_enabled = False
    user.mfa_secret = None
    await db.execute(delete(AuthThrottle).where(AuthThrottle.key == f"mfa:{user.id}"))
    await write_audit(db, user_id=None, action="reset_mfa", entity="user", entity_id=str(user.id))
    await db.commit()
    return True


async def main(email: str) -> int:
    async with SessionLocal() as db:
        if not await reset_mfa(db, email):
            print(f"Không tìm thấy tài khoản: {email}")
            return 1
    print(f"Đã đặt lại 2FA cho {email}. Hãy đăng nhập và bật lại 2FA ngay.")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    sys.exit(asyncio.run(main(sys.argv[1])))
