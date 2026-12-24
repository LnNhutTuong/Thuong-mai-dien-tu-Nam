"""Client HTTP đọc telemetry ThingsBoard (REST). Mọi lỗi mạng/HTTP/JSON đều quy về ThingsBoardError."""
import math
from functools import lru_cache

import httpx

from app.core.config import settings


class ThingsBoardError(Exception):
    """ThingsBoard không dùng được (chưa cấu hình, timeout, HTTP lỗi, dữ liệu sai định dạng)."""


Point = tuple[int, float]  # (timestamp_ms, value)


class ThingsBoardClient:
    def __init__(
        self,
        base_url: str,
        *,
        token: str = "",
        username: str = "",
        password: str = "",
        device_id: str = "",
        timeout: float = 5.0,
        transport: httpx.AsyncBaseTransport | None = None,  # test: truyền httpx.MockTransport
    ):
        self._base_url = base_url.rstrip("/")
        self._static_token = token
        self._username = username
        self._password = password
        self._device_id = device_id
        self._timeout = timeout
        self._transport = transport
        self._jwt: str | None = None

    @property
    def configured(self) -> bool:
        has_auth = bool(self._static_token or (self._username and self._password))
        return bool(self._base_url and self._device_id and has_auth)

    async def _token(self, http: httpx.AsyncClient, *, force_login: bool = False) -> str:
        if self._static_token:
            return self._static_token
        if self._jwt and not force_login:
            return self._jwt
        resp = await http.post("/api/auth/login", json={"username": self._username, "password": self._password})
        if resp.status_code >= 400:
            raise ThingsBoardError(f"ThingsBoard từ chối đăng nhập (HTTP {resp.status_code})")
        token = resp.json().get("token")
        if not token:
            raise ThingsBoardError("ThingsBoard không trả token đăng nhập")
        self._jwt = token
        return token

    async def _get(self, path: str, params: dict) -> dict:
        if not self.configured:
            raise ThingsBoardError("ThingsBoard chưa được cấu hình")
        try:
            async with httpx.AsyncClient(
                base_url=self._base_url, timeout=self._timeout, transport=self._transport
            ) as http:
                resp: httpx.Response | None = None
                for attempt in (0, 1):
                    token = await self._token(http, force_login=attempt == 1)
                    resp = await http.get(path, params=params, headers={"X-Authorization": f"Bearer {token}"})
                    # JWT hết hạn -> đăng nhập lại đúng 1 lần (chỉ khi dùng user/pass)
                    if resp.status_code == 401 and attempt == 0 and not self._static_token:
                        continue
                    break
                assert resp is not None
                if resp.status_code >= 400:
                    raise ThingsBoardError(f"ThingsBoard trả HTTP {resp.status_code}")
                data = resp.json()
        except ThingsBoardError:
            raise
        except (httpx.HTTPError, ValueError) as exc:  # Timeout, ConnectError, JSON hỏng...
            raise ThingsBoardError(f"Không đọc được ThingsBoard: {type(exc).__name__}") from exc
        if not isinstance(data, dict):
            raise ThingsBoardError("ThingsBoard trả dữ liệu sai định dạng")
        return data

    @property
    def _telemetry_path(self) -> str:
        return f"/api/plugins/telemetry/DEVICE/{self._device_id}/values/timeseries"

    @staticmethod
    def _parse(raw: dict, key: str) -> list[Point]:
        points: list[Point] = []
        for item in raw.get(key) or []:
            try:
                value = float(item["value"])
                ts = int(item["ts"])
            except (KeyError, TypeError, ValueError):
                continue
            if math.isfinite(value):
                points.append((ts, value))
        points.sort(key=lambda p: p[0])
        return points

    async def latest(self, keys: list[str]) -> dict[str, Point | None]:
        """Giá trị mới nhất của từng key (None nếu thiết bị chưa gửi key đó)."""
        raw = await self._get(self._telemetry_path, {"keys": ",".join(keys)})
        out: dict[str, Point | None] = {}
        for key in keys:
            pts = self._parse(raw, key)
            out[key] = pts[-1] if pts else None
        return out

    async def series(
        self, keys: list[str], start_ms: int, end_ms: int, interval_ms: int, limit: int = 500
    ) -> dict[str, list[Point]]:
        """Chuỗi thời gian đã gộp trung bình (AVG) theo `interval_ms`, tăng dần theo thời gian."""
        raw = await self._get(
            self._telemetry_path,
            {
                "keys": ",".join(keys),
                "startTs": start_ms,
                "endTs": end_ms,
                "interval": interval_ms,
                "agg": "AVG",
                "limit": limit,
                "orderBy": "ASC",
            },
        )
        return {key: self._parse(raw, key) for key in keys}


@lru_cache
def get_thingsboard() -> ThingsBoardClient:
    return ThingsBoardClient(
        settings.thingsboard_url,
        token=settings.thingsboard_token,
        username=settings.thingsboard_username,
        password=settings.thingsboard_password,
        device_id=settings.thingsboard_device_id,
        timeout=settings.thingsboard_timeout_seconds,
    )
