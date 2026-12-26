"""Cấu hình Celery + Beat định kỳ (dùng Redis làm broker).

Khởi chạy worker + beat:
    celery -A app.core.celery_app worker -B --loglevel=info
"""
from celery import Celery

from app.core.config import settings

BROKER_URL = settings.redis_url or "redis://redis:6379/0"

celery_app = Celery(
    "mgai_ecom",
    broker=BROKER_URL,
    backend=BROKER_URL,
    include=["app.modules.cart.tasks"],
)

celery_app.conf.update(
    timezone="UTC",
    enable_utc=True,
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    beat_schedule={
        "release-expired-cart-reservations-every-minute": {
            "task": "cart.release_expired_reservations",
            "schedule": 60.0,
        },
    },
)
