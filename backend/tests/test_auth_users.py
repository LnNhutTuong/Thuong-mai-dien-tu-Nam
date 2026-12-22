from sqlalchemy import update

from app.core.totp import current_totp
from app.modules.audit.models import AuditLog
from app.modules.audit.service import verify_chain
from tests.conftest import ADMIN, KTV, auth_headers, login


async def test_health(client):
    r = await client.get("/api/v1/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


async def test_login_ok_and_me_has_permissions(client):
    r = await login(client, *ADMIN)
    assert r.status_code == 200 and "refresh_token" in r.cookies
    me = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {r.json()['access_token']}"})
    body = me.json()
    assert me.status_code == 200 and body["role"] == "super_admin"
    assert len(body["permissions"]) == 36 and "warehouse:create" in body["permissions"]


async def test_me_permissions_for_technician(client):
    me = (await client.get("/api/v1/auth/me", headers=await auth_headers(client, KTV))).json()
    assert me["role"] == "farm_technician" and me["role_name"] == "KTV Nhà nấm"
    assert "warehouse:view" in me["permissions"]
    assert not any(p.startswith("finance:") or p.startswith("ecom:") for p in me["permissions"])


async def test_login_wrong_password(client):
    assert (await login(client, ADMIN[0], "sai-mat-khau")).status_code == 401


async def test_me_requires_token(client):
    assert (await client.get("/api/v1/auth/me")).status_code == 401


async def test_refresh_returns_new_access_token(client):
    await login(client, *ADMIN)
    r = await client.post("/api/v1/auth/refresh")
    assert r.status_code == 200 and r.json()["access_token"]


async def test_refresh_without_cookie_is_401(client):
    assert (await client.post("/api/v1/auth/refresh")).status_code == 401


async def test_users_requires_hr_permission(client):
    # KTV có hr:view (bản nháp) nhưng không có hr:create
    h = await auth_headers(client, KTV)
    assert (await client.get("/api/v1/users", headers=h)).status_code == 200
    body = {"email": "x@test.vn", "full_name": "X", "password": "Matkhau123", "role_code": "sales_cs"}
    assert (await client.post("/api/v1/users", headers=h, json=body)).status_code == 403


async def test_admin_creates_user_and_duplicate_conflict(client):
    h = await auth_headers(client, ADMIN[0], ADMIN[1])
    body = {"email": "moi@test.vn", "full_name": "Moi", "password": "Matkhau123", "role_code": "sales_cs"}
    assert (await client.post("/api/v1/users", headers=h, json=body)).status_code == 201
    assert (await client.post("/api/v1/users", headers=h, json=body)).status_code == 409


async def test_audit_chain_valid_then_tamper_detected(client, session_factory):
    await login(client, *ADMIN)
    await login(client, ADMIN[0], "sai")
    async with session_factory() as s:
        assert await verify_chain(s) is True
        await s.execute(update(AuditLog).where(AuditLog.id == 1).values(action="bi_sua"))
        await s.commit()
    async with session_factory() as s:
        assert await verify_chain(s) is False


async def test_totp_2fa_setup_login_and_disable(client):
    h = await auth_headers(client, ADMIN[0], ADMIN[1])
    me_before = (await client.get("/api/v1/auth/me", headers=h)).json()
    assert me_before["mfa_enabled"] is False

    # Setup TOTP -> trả secret & otpauth_uri
    setup_res = await client.post("/api/v1/auth/mfa/setup", headers=h)
    assert setup_res.status_code == 200
    secret = setup_res.json()["secret"]
    assert setup_res.json()["otpauth_uri"].startswith("otpauth://totp/")

    # Nhập sai OTP khi bật -> 422
    bad_enable = await client.post("/api/v1/auth/mfa/enable", headers=h, json={"code": "000000"})
    assert bad_enable.status_code == 422

    # Nhập đúng OTP -> bật thành công
    ok_enable = await client.post("/api/v1/auth/mfa/enable", headers=h, json={"code": current_totp(secret)})
    assert ok_enable.status_code == 200
    assert ok_enable.json()["mfa_enabled"] is True

    # Đăng nhập lại -> yêu cầu OTP 2FA, chưa cấp access_token
    login_res = await login(client, *ADMIN)
    assert login_res.status_code == 200
    login_data = login_res.json()
    assert login_data["mfa_required"] is True
    assert login_data["access_token"] is None
    mfa_token = login_data["mfa_token"]

    # Xác thực OTP sai -> 422
    bad_verify = await client.post(
        "/api/v1/auth/mfa/verify-login",
        json={"mfa_token": mfa_token, "code": "000000"},
    )
    assert bad_verify.status_code == 422

    # Xác thực OTP đúng -> cấp access_token + refresh cookie
    ok_verify = await client.post(
        "/api/v1/auth/mfa/verify-login",
        json={"mfa_token": mfa_token, "code": current_totp(secret)},
    )
    assert ok_verify.status_code == 200
    new_h = {"Authorization": f"Bearer {ok_verify.json()['access_token']}"}
    assert (await client.get("/api/v1/auth/me", headers=new_h)).json()["mfa_enabled"] is True

    # Tắt 2FA (sai mật khẩu -> 401; đúng mật khẩu + OTP -> 200)
    bad_pwd = await client.post(
        "/api/v1/auth/mfa/disable",
        headers=new_h,
        json={"password": "sai", "code": current_totp(secret)},
    )
    assert bad_pwd.status_code == 401

    ok_dis = await client.post(
        "/api/v1/auth/mfa/disable",
        headers=new_h,
        json={"password": ADMIN[1], "code": current_totp(secret)},
    )
    assert ok_dis.status_code == 200
    assert ok_dis.json()["mfa_enabled"] is False
