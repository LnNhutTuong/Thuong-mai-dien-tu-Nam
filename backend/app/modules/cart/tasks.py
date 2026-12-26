"""Celery task định kỳ mỗi 1 phút giải phóng reserved_quantity của reservation quá hạn 15 phút (T07.5)."""
import asyncio
import logging

from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.celery_app import celery_app
from app.core.config import settings
from app.modules.cart.service import release_expired_reservations

log = logging.getLogger("app.cart.tasks")


async def _run_release_expired() -> int:
    # Tạo engine riêng với NullPool cho từng vòng lặp asyncio.run() của Celery để tránh lỗi lệch event loop
    task_engine = create_async_engine(settings.database_url, poolclass=NullPool)
    factory = async_sessionmaker(task_engine, expire_on_commit=False)
    try:
        async with factory() as db:
            return await release_expired_reservations(db)
    finally:
        await task_engine.dispose()


@celery_app.task(name="cart.release_expired_reservations")
def release_expired_reservations_task() -> int:
    released = asyncio.run(_run_release_expired())
    if released:
        log.info("Đã giải phóng %d phiếu giữ chỗ tồn kho quá hạn 15 phút", released)
    return released
