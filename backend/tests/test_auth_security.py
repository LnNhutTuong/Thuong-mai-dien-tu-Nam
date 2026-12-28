"""Chống dò mật khẩu/OTP, thu hồi phiên khi đăng xuất, bắt buộc 2FA (FR-ERP-19)."""
from datetime import datetime, timedelta, timezone

import pytest

from app.core.config import settings
from app.core.totp import current_totp
from app.modules.auth.models import AuthThrottle
from app.reset_mfa import reset_mfa
from tests.conftest import ADMIN, KETOAN, THUKHO, DEV_PASSWORD, auth_headers, login


@pytest.fixture
def forced_2fa(monkeypatch):
    monkeypatch.setattr(settings, "enforce_admin_2fa", True)


async def test_lockout_after_wrong_passwords_then_expires(client, session_factory):
    for _ in range(settings.login_max_failures):
        assert (await login(client, THUKHO, "sai-mat-khau")).status_code == 401
    # Đã khóa: mật khẩu đúng cũng bị từ chối
    locked = await login(client, THUKHO, DEV_PASSWORD)
    assert locked.status_code == 429 and "thử lại" in locked.json()["detail"]
    # Viết hoa email không né được khóa
    assert (await login(client, THUKHO.upper(), "x")).status_code == 429
    # Tài khoản khác không bị ảnh hưởng
    assert (await login(client, *ADMIN)).status_code == 200

    async with session_factory() as s:
        row = await s.get(AuthThrottle, f"login:{THUKHO}|127.0.0.1")
        row.locked_until = datetime.now(timezone.utc) - timedelta(seconds=1)
        await s.commit()
    assert (await login(client, THUKHO, DEV_PASSWORD)).status_code == 200


async def test_success_resets_failure_counter(client):
    for _ in range(2):
        for _ in range(settings.login_max_failures - 1):
            assert (await login(client, THUKHO, "sai")).status_code == 401
        assert (await login(client, THUKHO, DEV_PASSWORD)).status_code == 200


async def test_very_long_email_is_rejected_not_500(client):
    assert (await login(client, "a" * 60 + "@" + "b" * 60 + ".com", "x")).status_code == 401
    assert (await login(client, "a" * 300 + "@x.com", "x")).status_code == 422


async def test_logout_revokes_refresh_token_only_for_that_session(client):
    assert (await login(client, *ADMIN)).status_code == 200
    other = client.cookies.get("refresh_token")
    client.cookies.clear()
    assert (await login(client, *ADMIN)).status_code == 200
    stolen = client.cookies.get("refresh_token")

    assert (await client.post("/api/v1/auth/logout")).status_code == 204
    client.cookies.clear()
    client.cookies.set("refresh_token", stolen)
    assert (await client.post("/api/v1/auth/refresh")).status_code == 401
    client.cookies.clear()
    client.cookies.set("refresh_token", other)
    assert (await client.post("/api/v1/auth/refresh")).status_code == 200


@pytest.mark.parametrize("email,password", [ADMIN, (KETOAN, DEV_PASSWORD)])
async def test_admin_and_accountant_must_enable_2fa(client, forced_2fa, email, password):
    h = await auth_headers(client, email, password)
    me = (await client.get("/api/v1/auth/me", headers=h)).json()
    assert me["mfa_setup_required"] is True
    blocked = await client.get("/api/v1/warehouses", headers=h)
    assert blocked.status_code == 403 and "2FA" in blocked.json()["detail"]

    secret = (await client.post("/api/v1/auth/mfa/setup", headers=h)).json()["secret"]
    done = await client.post("/api/v1/auth/mfa/enable", headers=h, json={"code": current_totp(secret)})
    assert done.status_code == 200 and done.json()["mfa_setup_required"] is False
    # Token cấp trước khi bật 2FA hết hiệu lực; cookie mới lấy lại được token (frontend tự làm)
    assert (await client.get("/api/v1/warehouses", headers=h)).status_code == 401
    token = (await client.post("/api/v1/auth/refresh")).json()["access_token"]
    h = {"Authorization": f"Bearer {token}"}
    assert (await client.get("/api/v1/warehouses", headers=h)).status_code == 200
    # Không cho tắt
    off = await client.post(
        "/api/v1/auth/mfa/disable", headers=h, json={"password": password, "code": current_totp(secret)}
    )
    assert off.status_code == 403


async def test_other_roles_do_not_need_2fa(client, forced_2fa):
    h = await auth_headers(client, THUKHO)
    assert (await client.get("/api/v1/auth/me", headers=h)).json()["mfa_setup_required"] is False
    assert (await client.get("/api/v1/warehouses", headers=h)).status_code == 200


async def test_lockout_after_wrong_otp(client):
    h = await auth_headers(client, *ADMIN)
    secret = (await client.post("/api/v1/auth/mfa/setup", headers=h)).json()["secret"]
    await client.post("/api/v1/auth/mfa/enable", headers=h, json={"code": current_totp(secret)})
    token = (await login(client, *ADMIN)).json()["mfa_token"]
    wrong = "000000" if current_totp(secret) != "000000" else "111111"
    for _ in range(settings.login_max_failures):
        r = await client.post("/api/v1/auth/mfa/verify-login", json={"mfa_token": token, "code": wrong})
        assert r.status_code == 422
    r = await client.post(
        "/api/v1/auth/mfa/verify-login", json={"mfa_token": token, "code": current_totp(secret)}
    )
    assert r.status_code == 429


async def _enable_2fa(client, email, password) -> str:
    h = await auth_headers(client, email, password)
    secret = (await client.post("/api/v1/auth/mfa/setup", headers=h)).json()["secret"]
    r = await client.post("/api/v1/auth/mfa/enable", headers=h, json={"code": current_totp(secret)})
    assert r.status_code == 200
    return secret


async def _otp_login(client, email, password, secret) -> str:
    token = (await login(client, email, password)).json()["mfa_token"]
    r = await client.post(
        "/api/v1/auth/mfa/verify-login", json={"mfa_token": token, "code": current_totp(secret)}
    )
    return r.json()["access_token"]


async def test_session_opened_before_2fa_cannot_be_reused(client):
    assert (await login(client, THUKHO, DEV_PASSWORD)).status_code == 200
    old_refresh = client.cookies.get("refresh_token")
    old_access = (await client.post("/api/v1/auth/refresh")).json()["access_token"]
    client.cookies.clear()

    await _enable_2fa(client, THUKHO, DEV_PASSWORD)
    client.cookies.clear()
    client.cookies.set("refresh_token", old_refresh)
    assert (await client.post("/api/v1/auth/refresh")).status_code == 401
    h = {"Authorization": f"Bearer {old_access}"}
    assert (await client.get("/api/v1/warehouses", headers=h)).status_code == 401


async def test_reset_mfa_tool_then_new_secret_invalidates_old_sessions(client, session_factory):
    secret = await _enable_2fa(client, *ADMIN)
    client.cookies.clear()
    first = {"Authorization": f"Bearer {await _otp_login(client, *ADMIN, secret)}"}

    async with session_factory() as s:
        assert await reset_mfa(s, ADMIN[0].upper()) is True
        assert await reset_mfa(s, "khong-co@mgai.local") is False
    client.cookies.clear()
    await _enable_2fa(client, *ADMIN)
    assert (await client.get("/api/v1/warehouses", headers=first)).status_code == 401


async def test_wrong_password_when_disabling_2fa_is_422_not_401(client):
    secret = await _enable_2fa(client, THUKHO, DEV_PASSWORD)
    h = {"Authorization": f"Bearer {await _otp_login(client, THUKHO, DEV_PASSWORD, secret)}"}
    r = await client.post(
        "/api/v1/auth/mfa/disable", headers=h, json={"password": "sai", "code": current_totp(secret)}
    )
    assert r.status_code == 422


async def test_account_ceiling_counts_across_ips(client, monkeypatch):
    monkeypatch.setattr(settings, "login_max_failures_per_account", 8)
    from app.modules.auth import router as auth_router

    ip = {"value": "10.0.0.1"}
    monkeypatch.setattr(auth_router, "client_ip", lambda request: ip["value"])
    for _ in range(settings.login_max_failures):
        assert (await login(client, THUKHO, "sai")).status_code == 401
    assert (await login(client, THUKHO, DEV_PASSWORD)).status_code == 429
    # Chủ tài khoản ở IP khác vẫn vào được
    ip["value"] = "10.0.0.2"
    assert (await login(client, THUKHO, DEV_PASSWORD)).status_code == 200
    # Đổi IP liên tục thì chạm trần của tài khoản
    for n in range(3):
        ip["value"] = f"10.0.1.{n}"
        assert (await login(client, THUKHO, "sai")).status_code == 401
    ip["value"] = "10.0.0.3"
    assert (await login(client, THUKHO, DEV_PASSWORD)).status_code == 429
