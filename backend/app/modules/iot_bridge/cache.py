"""Cache JSON đơn giản: Redis nếu có, tự rơi về bộ nhớ tiến trình khi Redis lỗi/chưa cấu hình."""
import json
import logging
import time
from functools import lru_cache
from typing import Any

from app.core.config import settings

log = logging.getLogger("app.iot_bridge")


class JsonCache:
    def __init__(self, redis_url: str = ""):
        self._memory: dict[str, tuple[float, str]] = {}
        self._redis: Any = None
        if redis_url:
            try:
                import redis.asyncio as aioredis  # import muộn: thiếu thư viện vẫn chạy bằng bộ nhớ

                self._redis = aioredis.from_url(
                    redis_url, decode_responses=True, socket_timeout=1.0, socket_connect_timeout=1.0
                )
            except Exception as exc:  # noqa: BLE001
                log.warning("Không khởi tạo được Redis (%s) -> dùng cache bộ nhớ", exc)

    async def get(self, key: str) -> dict | None:
        raw: str | None = None
        if self._redis is not None:
            try:
                raw = await self._redis.get(key)
                return json.loads(raw) if raw else None
            except Exception as exc:  # noqa: BLE001
                log.warning("Redis get lỗi (%s) -> dùng cache bộ nhớ", exc)
        item = self._memory.get(key)
        if not item:
            return None
        expires_at, raw = item
        if expires_at < time.monotonic():
            self._memory.pop(key, None)
            return None
        return json.loads(raw)

    async def set(self, key: str, value: dict, ttl: int) -> None:
        raw = json.dumps(value, ensure_ascii=False, default=str)
        if self._redis is not None:
            try:
                await self._redis.set(key, raw, ex=ttl)
                return
            except Exception as exc:  # noqa: BLE001
                log.warning("Redis set lỗi (%s) -> dùng cache bộ nhớ", exc)
        self._memory[key] = (time.monotonic() + ttl, raw)

    async def delete(self, key: str) -> None:
        if self._redis is not None:
            try:
                await self._redis.delete(key)
            except Exception as exc:  # noqa: BLE001
                log.warning("Redis delete lỗi (%s)", exc)
        self._memory.pop(key, None)


@lru_cache
def get_cache() -> JsonCache:
    return JsonCache(settings.redis_url)
