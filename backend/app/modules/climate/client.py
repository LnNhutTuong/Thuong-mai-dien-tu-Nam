"""Đẩy ngưỡng xuống ThingsBoard bằng thuộc tính SHARED_SCOPE của một thiết bị.

Chỉ gửi thật khi khai đủ THINGSBOARD_URL, tài khoản hoặc token, và THINGSBOARD_TARGET_DEVICE_ID.
Thiếu một trong số đó thì hệ thống ghi nhật ký giả lập. Định dạng dữ liệu là tạm, chốt lại khi
bên SCADA cho biết thiết bị đọc khóa nào.
"""
import httpx

from app.core.config import settings


class ClimatePushError(Exception):
    pass


def is_live() -> bool:
    has_auth = bool(settings.thingsboard_token or (settings.thingsboard_username and settings.thingsboard_password))
    return bool(settings.thingsboard_url and settings.thingsboard_target_device_id and has_auth)


async def push_attributes(attributes: dict, transport: httpx.AsyncBaseTransport | None = None) -> None:
    path = f"/api/plugins/telemetry/DEVICE/{settings.thingsboard_target_device_id}/attributes/SHARED_SCOPE"
    try:
        async with httpx.AsyncClient(
            base_url=settings.thingsboard_url.rstrip("/"),
            timeout=settings.thingsboard_timeout_seconds,
            transport=transport,
        ) as http:
            token = settings.thingsboard_token
            if not token:
                login = await http.post("/api/auth/login", json={
                    "username": settings.thingsboard_username, "password": settings.thingsboard_password})
                if login.status_code >= 400:
                    raise ClimatePushError(f"ThingsBoard từ chối đăng nhập (HTTP {login.status_code})")
                token = login.json().get("token")
                if not token:
                    raise ClimatePushError("ThingsBoard không trả token đăng nhập")
            reply = await http.post(path, json=attributes, headers={"X-Authorization": f"Bearer {token}"})
            if reply.status_code >= 400:
                raise ClimatePushError(f"ThingsBoard trả HTTP {reply.status_code}")
    except ClimatePushError:
        raise
    except (httpx.HTTPError, httpx.InvalidURL, ValueError, AttributeError) as exc:
        raise ClimatePushError(f"Không kết nối được ThingsBoard: {type(exc).__name__}") from exc
