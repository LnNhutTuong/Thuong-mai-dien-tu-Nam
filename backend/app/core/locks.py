"""Khóa mức giao dịch dùng chung: giữ tới khi commit/rollback.

Trên SQLite (pytest) các khóa này không có tác dụng, nên lỗi tranh chấp phải thử trên PostgreSQL.
"""
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

# Không dùng gian số 7001 (audit hash chain)
ORDER_CODE = 7101
BATCH_CODE = 7102
LOT_CODE = 7103
AUTH_THROTTLE = 7104
FARM_TASK = 7105
USER_ADMIN = 7106


async def xact_lock(db: AsyncSession, namespace: int, key: str = "") -> None:
    """Advisory lock: tuần tự hóa các giao dịch cùng namespace (và cùng key nếu có)."""
    if db.bind.dialect.name != "postgresql":
        return
    if key:
        await db.execute(
            text("SELECT pg_advisory_xact_lock(:ns, hashtext(:key))"), {"ns": namespace, "key": key}
        )
    else:
        await db.execute(text("SELECT pg_advisory_xact_lock(:ns)"), {"ns": namespace})


async def get_for_update(db: AsyncSession, model, ident: int):
    """Đọc một dòng theo id và khóa nó, luôn lấy giá trị mới nhất trong CSDL."""
    return await db.scalar(
        select(model)
        .where(model.id == ident)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
