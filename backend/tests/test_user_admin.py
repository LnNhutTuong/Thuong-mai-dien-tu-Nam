"""FR-ERP-19: Super Admin quản lý tài khoản và phân quyền; phiên cũ mất hiệu lực khi cần."""
from sqlalchemy import select

from app.core.config import settings
from app.modules.audit.models import AuditLog
from app.seed import seed_permissions
from tests.conftest import ADMIN, KTV, QUANLY, SALES, auth_headers, login

NEW = {"email": "moi@test.vn", "full_name": "Người Mới", "password": "Matkhau123", "role_code": "sales_cs"}


async def _admin(client):
    return await auth_headers(client, *ADMIN)


async def _create(client, h, **extra):
    r = await client.post("/api/v1/users", headers=h, json={**NEW, **extra})
    assert r.status_code == 201, r.text
    return r.json()["id"]


async def _session(client, email, password):
    """(header, cookie refresh) của một lần đăng nhập."""
    client.cookies.clear()
    r = await login(client, email, password)
    assert r.status_code == 200, r.text
    cookies = dict(client.cookies)
    client.cookies.clear()
    return {"Authorization": f"Bearer {r.json()['access_token']}"}, cookies


async def _me(client, headers):
    return (await client.get("/api/v1/auth/me", headers=headers)).status_code


async def _refresh(client, cookies):
    client.cookies.clear()
    client.cookies.update(cookies)
    status = (await client.post("/api/v1/auth/refresh")).status_code
    client.cookies.clear()
    return status


async def test_only_super_admin_manages_accounts(client):
    admin = await _admin(client)
    uid = await _create(client, admin)
    manager = await auth_headers(client, QUANLY)
    # được cấp mọi quyền nhân sự vẫn không tự tạo được tài khoản hay sửa phân quyền
    admin = await _admin(client)
    r = await client.put("/api/v1/users/roles/farm_manager", headers=admin,
                         json={"permissions": ["hr:create", "hr:update", "hr:delete", "hr:approve"]})
    assert r.status_code == 200, r.text
    for method, url, body in (
        ("POST", "/api/v1/users", {**NEW, "email": "a@test.vn", "role_code": "super_admin"}),
        ("PATCH", f"/api/v1/users/{uid}", {"role_code": "super_admin"}),
        ("POST", f"/api/v1/users/{uid}/password", {"password": "Matkhau999"}),
        ("GET", "/api/v1/users/roles", None),
        ("PUT", "/api/v1/users/roles/farm_manager", {"permissions": ["finance:view"]}),
    ):
        r = await client.request(method, url, headers=manager, json=body)
        assert r.status_code == 403, (method, url, r.text)


async def test_list_shows_2fa_state_and_update_changes_name_and_role(client):
    admin = await _admin(client)
    uid = await _create(client, admin)
    row = next(u for u in (await client.get("/api/v1/users", headers=admin)).json() if u["id"] == uid)
    assert row["mfa_enabled"] is False and row["last_login"] is None
    assert "password_hash" not in row and "mfa_secret" not in row

    r = await client.patch(f"/api/v1/users/{uid}", headers=admin,
                           json={"full_name": "  Đổi Tên ", "role_code": "warehouse_keeper"})
    assert r.status_code == 200, r.text
    assert r.json()["full_name"] == "Đổi Tên" and r.json()["role"] == "warehouse_keeper"
    assert (await client.patch(f"/api/v1/users/{uid}", headers=admin, json={"role_code": "vua"})).status_code == 422
    assert (await client.patch(f"/api/v1/users/{uid}", headers=admin, json={"full_name": "  "})).status_code == 422
    assert (await client.patch("/api/v1/users/9999", headers=admin, json={"full_name": "X"})).status_code == 404


async def test_security_details_hidden_from_non_super_admin(client):
    ktv = await auth_headers(client, KTV)  # có hr:view
    rows = (await client.get("/api/v1/users", headers=ktv)).json()
    assert rows and all(u["mfa_enabled"] is None and u["last_login"] is None for u in rows)


async def test_confirming_order_needs_approve_permission(client):
    admin = await _admin(client)
    base = ["ecom:view", "ecom:create", "ecom:update"]
    r = await client.put("/api/v1/users/roles/sales_cs", headers=admin, json={"permissions": base})
    assert r.status_code == 200, r.text
    sales = await auth_headers(client, SALES)
    for url in ("/api/v1/orders/999/confirm", "/api/v1/admin/orders/999/confirm"):
        assert (await client.post(url, headers=sales, json={})).status_code == 403
    admin = await _admin(client)
    await client.put("/api/v1/users/roles/sales_cs", headers=admin, json={"permissions": [*base, "ecom:approve"]})
    sales = await auth_headers(client, SALES)
    for url in ("/api/v1/orders/999/confirm", "/api/v1/admin/orders/999/confirm"):
        assert (await client.post(url, headers=sales, json={})).status_code == 404


async def test_admin_cannot_lock_or_demote_self(client):
    admin = await _admin(client)
    me = (await client.get("/api/v1/auth/me", headers=admin)).json()["id"]
    for body in ({"role_code": "sales_cs"}, {"is_active": False}):
        assert (await client.patch(f"/api/v1/users/{me}", headers=admin, json=body)).status_code == 422
    assert (await client.post(f"/api/v1/users/{me}/password", headers=admin,
                              json={"password": "Matkhau999"})).status_code == 422


async def test_lock_account_ends_sessions_even_after_unlock(client):
    admin = await _admin(client)
    uid = await _create(client, admin)
    headers, cookies = await _session(client, NEW["email"], NEW["password"])
    assert await _me(client, headers) == 200

    admin = await _admin(client)
    assert (await client.patch(f"/api/v1/users/{uid}", headers=admin, json={"is_active": False})).status_code == 200
    assert await _me(client, headers) == 401
    assert await _refresh(client, cookies) == 401
    assert (await login(client, NEW["email"], NEW["password"])).status_code == 401

    admin = await _admin(client)
    assert (await client.patch(f"/api/v1/users/{uid}", headers=admin, json={"is_active": True})).status_code == 200
    assert await _me(client, headers) == 401 and await _refresh(client, cookies) == 401
    fresh, _ = await _session(client, NEW["email"], NEW["password"])
    assert await _me(client, fresh) == 200


async def test_reset_password_ends_sessions_unlocks_and_is_audited(client, session_factory):
    admin = await _admin(client)
    uid = await _create(client, admin)
    headers, cookies = await _session(client, NEW["email"], NEW["password"])
    for _ in range(settings.login_max_failures + 1):
        await login(client, NEW["email"], "sai-mat-khau")
    assert (await login(client, NEW["email"], NEW["password"])).status_code == 429

    admin = await _admin(client)
    assert (await client.post(f"/api/v1/users/{uid}/password", headers=admin,
                              json={"password": "ngan"})).status_code == 422
    r = await client.post(f"/api/v1/users/{uid}/password", headers=admin, json={"password": "MatkhauMoi456"})
    assert r.status_code == 204, r.text
    assert await _me(client, headers) == 401
    assert await _refresh(client, cookies) == 401
    assert (await login(client, NEW["email"], NEW["password"])).status_code == 401
    fresh, _ = await _session(client, NEW["email"], "MatkhauMoi456")
    assert await _me(client, fresh) == 200

    async with session_factory() as s:
        row = await s.scalar(select(AuditLog).where(AuditLog.action == "reset_user_password"))
        assert row is not None
        assert "MatkhauMoi456" not in str(row.after) and "password" not in str(row.after)


async def test_role_permissions_take_effect_and_survive_restart(client, session_factory):
    admin = await _admin(client)
    matrix = (await client.get("/api/v1/users/roles", headers=admin)).json()
    assert [m["code"] for m in matrix["modules"]] == ["ecom", "batch", "warehouse", "hr", "trace", "finance"]
    assert [a["label"] for a in matrix["actions"]] == ["Xem", "Tạo", "Sửa", "Xóa", "Duyệt", "Xuất Excel"]
    by_code = {r["code"]: r for r in matrix["roles"]}
    assert len(by_code) == 6 and by_code["super_admin"]["editable"] is False
    assert by_code["farm_technician"]["user_count"] == 1
    assert "batch:create" not in by_code["farm_technician"]["permissions"]

    # KTV được tạo lô: tự kèm quyền xem
    r = await client.put("/api/v1/users/roles/farm_technician", headers=admin, json={"permissions": ["batch:create"]})
    assert r.status_code == 200, r.text
    after = {x["code"]: x for x in r.json()["roles"]}["farm_technician"]["permissions"]
    assert after == ["batch:view", "batch:create"]
    ktv = await auth_headers(client, KTV)
    assert (await client.get("/api/v1/auth/me", headers=ktv)).json()["permissions"] == ["batch:create", "batch:view"]
    assert (await client.get("/api/v1/warehouses", headers=ktv)).status_code == 403
    assert (await client.post("/api/v1/batches", headers=ktv,
                              json={"formula_id": 999, "strain_source": "F1", "bag_count": 1})).status_code != 403

    async with session_factory() as s:  # khởi động lại không được điền đè quyền đã chỉnh
        await seed_permissions(s)
        await s.commit()
    admin = await _admin(client)
    roles = {x["code"]: x for x in (await client.get("/api/v1/users/roles", headers=admin)).json()["roles"]}
    assert roles["farm_technician"]["permissions"] == ["batch:view", "batch:create"]


async def test_role_permissions_rejects_bad_input(client):
    admin = await _admin(client)
    put = lambda code, perms: client.put(f"/api/v1/users/roles/{code}", headers=admin, json={"permissions": perms})
    assert (await put("super_admin", ["batch:view"])).status_code == 422
    assert (await put("sales_cs", [])).status_code == 422
    assert (await put("sales_cs", ["batch:fly"])).status_code == 422
    assert (await put("khong_co", ["batch:view"])).status_code == 404
    sales = await auth_headers(client, SALES)
    assert (await client.get("/api/v1/batches", headers=sales)).status_code == 403
