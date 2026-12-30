"""Lưu trữ mã OTP ngắn hạn trên Redis có TTL (kèm fallback bộ nhớ khi chạy test không có Redis)."""
import hashlib
import hmac
import json
import secrets
import time
from typing import Any

from redis.asyncio import Redis

from app.core.config import settings

MAX_OTP_ATTEMPTS = 5


def _otp_hash(phone: str, code: str) -> str:
    msg = f"{phone}:{code}".encode("utf-8")
    return hmac.new(settings.secret_key.encode("utf-8"), msg, hashlib.sha256).hexdigest()


class OtpStore:
    def __init__(self) -> None:
        self._mem: dict[str, tuple[float, str]] = {}

    def _key(self, phone: str) -> str:
        return f"otp:customer:{phone}"

    async def _redis(self) -> Redis | None:
        url = settings.redis_url.strip()
        if not url:
            return None
        try:
            return Redis.from_url(url, decode_responses=True, socket_connect_timeout=1.5)
        except Exception:
            return None

    async def issue_otp(self, phone: str, ttl_seconds: int | None = None) -> tuple[str, int]:
        ttl = ttl_seconds or settings.otp_ttl_seconds
        code = f"{secrets.randbelow(1_000_000):06d}"
        payload = json.dumps({"hash": _otp_hash(phone, code), "attempts": 0})
        key = self._key(phone)

        r = await self._redis()
        if r is not None:
            try:
                await r.setex(key, ttl, payload)
                return code, ttl
            except Exception:
                pass
            finally:
                await r.aclose()

        self._mem[key] = (time.monotonic() + ttl, payload)
        return code, ttl

    async def verify_otp(self, phone: str, code: str) -> tuple[bool, str]:
        key = self._key(phone)
        r = await self._redis()
        raw: str | None = None
        remaining_ttl = settings.otp_ttl_seconds

        if r is not None:
            try:
                raw = await r.get(key)
                if raw is not None:
                    ttl_val = await r.ttl(key)
                    if ttl_val and ttl_val > 0:
                        remaining_ttl = int(ttl_val)
            except Exception:
                raw = None
            finally:
                await r.aclose()

        if raw is None:
            mem_entry = self._mem.get(key)
            if mem_entry:
                exp_ts, val = mem_entry
                if exp_ts > time.monotonic():
                    raw = val
                    remaining_ttl = max(1, int(exp_ts - time.monotonic()))
                else:
                    self._mem.pop(key, None)

        if raw is None:
            return False, "Mã OTP đã hết hạn hoặc chưa được yêu cầu"

        data: dict[str, Any] = json.loads(raw)
        attempts = int(data.get("attempts", 0))
        if attempts >= MAX_OTP_ATTEMPTS:
            await self.clear_otp(phone)
            return False, "Bạn đã nhập sai OTP quá 5 lần, vui lòng yêu cầu mã mới"

        expected_hash = str(data.get("hash", ""))
        provided_hash = _otp_hash(phone, code.strip())
        if hmac.compare_digest(expected_hash, provided_hash):
            await self.clear_otp(phone)
            return True, "OK"

        # Tăng số lần nhập sai
        data["attempts"] = attempts + 1
        updated = json.dumps(data)
        r2 = await self._redis()
        if r2 is not None:
            try:
                await r2.setex(key, remaining_ttl, updated)
            except Exception:
                self._mem[key] = (time.monotonic() + remaining_ttl, updated)
            finally:
                await r2.aclose()
        else:
            self._mem[key] = (time.monotonic() + remaining_ttl, updated)

        left = MAX_OTP_ATTEMPTS - data["attempts"]
        if left <= 0:
            await self.clear_otp(phone)
            return False, "Bạn đã nhập sai OTP quá 5 lần, vui lòng yêu cầu mã mới"
        return False, f"Mã OTP không chính xác (còn {left} lần thử)"

    async def clear_otp(self, phone: str) -> None:
        key = self._key(phone)
        self._mem.pop(key, None)
        r = await self._redis()
        if r is not None:
            try:
                await r.delete(key)
            except Exception:
                pass
            finally:
                await r.aclose()


otp_store = OtpStore()
