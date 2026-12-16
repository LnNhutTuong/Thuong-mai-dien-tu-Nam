from sqlalchemy import update

from app.models import AuditLog
from app.services_audit import verify_chain
from tests.conftest import ADMIN, login


async def test_health(client):
    r = await client.get("/api/v1/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


async def test_login_ok_and_me(client):
    r = await login(client, *ADMIN)
    assert r.status_code == 200
    assert "refresh_token" in r.cookies
    token = r.json()["access_token"]
    me = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200 and me.json()["role"] == "super_admin"


async def test_login_wrong_password(client):
    r = await login(client, ADMIN[0], "sai-mat-khau")
    assert r.status_code == 401


async def test_me_requires_token(client):
    assert (await client.get("/api/v1/auth/me")).status_code == 401


async def test_refresh_returns_new_access_token(client):
    await login(client, *ADMIN)  # cookie tu luu trong client
    r = await client.post("/api/v1/auth/refresh")
    assert r.status_code == 200 and r.json()["access_token"]


async def test_rbac_forbidden_then_allowed(client):
    tok = (await login(client, *ADMIN)).json()["access_token"]
    h = {"Authorization": f"Bearer {tok}"}
    r = await client.post("/api/v1/users", headers=h, json={
        "email": "ql@test.vn", "full_name": "Quan Ly", "password": "Matkhau123", "role_code": "farm_manager"})
    assert r.status_code == 201
    # vai tro farm_manager chua duoc cap quyen nao -> 403
    client.cookies.clear()
    tok2 = (await login(client, "ql@test.vn", "Matkhau123")).json()["access_token"]
    r = await client.get("/api/v1/users", headers={"Authorization": f"Bearer {tok2}"})
    assert r.status_code == 403
    # Super Admin thi duoc
    assert (await client.get("/api/v1/users", headers=h)).status_code == 200


async def test_duplicate_email_conflict(client):
    tok = (await login(client, *ADMIN)).json()["access_token"]
    body = {"email": ADMIN[0], "full_name": "X", "password": "Matkhau123", "role_code": "sales_cs"}
    r = await client.post("/api/v1/users", headers={"Authorization": f"Bearer {tok}"}, json=body)
    assert r.status_code == 409


async def test_audit_chain_valid_then_tamper_detected(client, session_factory):
    await login(client, *ADMIN)
    await login(client, ADMIN[0], "sai")  # tao them 1 dong audit
    async with session_factory() as s:
        assert await verify_chain(s) is True
        await s.execute(update(AuditLog).where(AuditLog.id == 1).values(action="bi_sua"))
        await s.commit()
    async with session_factory() as s:
        assert await verify_chain(s) is False
