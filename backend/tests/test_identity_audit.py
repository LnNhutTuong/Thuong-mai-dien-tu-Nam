"""Một nguồn tên cho nhân viên và tài khoản; màn nhật ký kiểm toán (FR-ERP-25)."""
from datetime import timedelta

from sqlalchemy import update

from app.core.clock import today_vn
from app.modules.audit.models import AuditLog
from tests.conftest import ADMIN, DEV_PASSWORD, KTV, QUANLY, auth_headers

NEW = {"email": "nv@test.vn", "password": "Matkhau123", "role_code": "farm_technician"}


async def _employee(client, h, **data):
    r = await client.post("/api/v1/hr/employees", headers=h,
                          json={"full_name": "Lê Văn Hồ Sơ", "position": "farm_technician"} | data)
    assert r.status_code == 201, r.text
    return r.json()


async def _account(client, h, user_id):
    return next(u for u in (await client.get("/api/v1/users", headers=h)).json() if u["id"] == user_id)


async def _rename(client, h, employee_id, name):
    r = await client.put(f"/api/v1/hr/employees/{employee_id}", headers=h,
                         json={"full_name": name, "position": "farm_technician"})
    assert r.status_code == 200, r.text
    return r.json()


async def test_account_takes_its_name_from_the_profile(client):
    admin = await auth_headers(client, *ADMIN)
    emp = await _employee(client, admin)
    r = await client.post("/api/v1/users", headers=admin,
                          json=NEW | {"employee_id": emp["id"], "full_name": "Tên gõ khác"})
    assert r.status_code == 201, r.text
    uid = r.json()["id"]
    assert r.json()["full_name"] == "Lê Văn Hồ Sơ"

    # sửa hồ sơ thì tài khoản đổi theo, và form nhân sự (không gửi user_id) không làm mất liên kết
    assert (await _rename(client, admin, emp["id"], "Lê Văn Đổi Tên"))["user_id"] == uid
    account = await _account(client, admin, uid)
    assert (account["full_name"], account["employee_code"]) == ("Lê Văn Đổi Tên", f"NV-{emp['id']:03d}")
    me = await auth_headers(client, NEW["email"], NEW["password"])
    assert (await client.get("/api/v1/auth/me", headers=me)).json()["full_name"] == "Lê Văn Đổi Tên"

    # không sửa tên từ phía tài khoản
    r = await client.patch(f"/api/v1/users/{uid}", headers=admin, json={"full_name": "Khác"})
    assert r.status_code == 422 and "NV-" in r.text
    # gửi lại đúng tên đang hiển thị thì không lỗi
    r = await client.patch(f"/api/v1/users/{uid}", headers=admin, json={"full_name": "Lê Văn Đổi Tên"})
    assert r.status_code == 200, r.text


async def test_create_account_needs_exactly_one_name_source(client):
    admin = await auth_headers(client, *ADMIN)
    assert (await client.post("/api/v1/users", headers=admin, json=NEW)).status_code == 422
    assert (await client.post("/api/v1/users", headers=admin, json=NEW | {"employee_id": 999})).status_code == 404
    gone = await _employee(client, admin, end_date=(today_vn() - timedelta(days=1)).isoformat())
    r = await client.post("/api/v1/users", headers=admin, json=NEW | {"employee_id": gone["id"]})
    assert r.status_code == 422, r.text
    options = (await client.get("/api/v1/users/employee-options", headers=admin)).json()
    assert gone["id"] not in [o["id"] for o in options]
    # lỗi giữa chừng không được để lại tài khoản
    assert NEW["email"] not in [u["email"] for u in (await client.get("/api/v1/users", headers=admin)).json()]


async def test_link_move_and_unlink(client):
    admin = await auth_headers(client, *ADMIN)
    ktv = next(u for u in (await client.get("/api/v1/users", headers=admin)).json() if u["email"] == KTV)
    first = await _employee(client, admin, full_name="Người Một")
    second = await _employee(client, admin, full_name="Người Hai")

    async def link(employee_id):
        r = await client.patch(f"/api/v1/users/{ktv['id']}", headers=admin, json={"employee_id": employee_id})
        assert r.status_code == 200, r.text
        return r.json()

    assert (await link(first["id"]))["full_name"] == "Người Một"
    assert (await link(second["id"]))["full_name"] == "Người Hai"
    rows = {e["id"]: e for e in (await client.get("/api/v1/hr/employees", headers=admin)).json()}
    assert rows[first["id"]]["user_id"] is None and rows[second["id"]]["user_id"] == ktv["id"]
    unlinked = await link(None)
    assert (unlinked["full_name"], unlinked["employee_id"]) == ("Người Hai", None)   # giữ tên đang hiển thị

    await link(first["id"])
    assert (await client.delete(f"/api/v1/hr/employees/{first['id']}", headers=admin)).status_code == 204
    account = await _account(client, admin, ktv["id"])
    assert (account["full_name"], account["employee_id"]) == ("Người Một", None)


async def test_only_super_admin_links_accounts(client):
    admin = await auth_headers(client, *ADMIN)
    granted = await client.put("/api/v1/users/roles/farm_manager", headers=admin,
                               json={"permissions": ["hr:view", "hr:create", "hr:update"]})
    assert granted.status_code == 200, granted.text
    manager = await auth_headers(client, QUANLY, DEV_PASSWORD)   # được sửa nhân sự, không được gắn tài khoản
    ktv = next(u for u in (await client.get("/api/v1/users", headers=admin)).json() if u["email"] == KTV)
    r = await client.post("/api/v1/hr/employees", headers=manager,
                          json={"full_name": "A", "position": "intern", "user_id": ktv["id"]})
    assert r.status_code == 403, r.text
    emp = await _employee(client, manager)
    r = await client.put(f"/api/v1/hr/employees/{emp['id']}", headers=manager,
                         json={"full_name": "A", "position": "intern", "user_id": ktv["id"]})
    assert r.status_code == 403
    assert (await client.get("/api/v1/users/employee-options", headers=manager)).status_code == 403


async def test_audit_log_is_read_only_and_super_admin_only(client, session_factory):
    admin = await auth_headers(client, *ADMIN)
    emp = await _employee(client, admin, full_name="Trước")
    await _rename(client, admin, emp["id"], "Sau")

    today = today_vn().isoformat()
    page = (await client.get(
        f"/api/v1/audit-logs?action=update_employee&date_from={today}&date_to={today}", headers=admin)).json()
    assert page["total"] == 1
    row = page["items"][0]
    assert (row["action_label"], row["entity_label"]) == ("Sửa hồ sơ nhân viên", "Nhân viên")
    assert (row["before"]["full_name"], row["after"]["full_name"]) == ("Trước", "Sau")
    assert row["user_email"] == ADMIN[0] and row["user_name"]
    tomorrow = (today_vn() + timedelta(days=1)).isoformat()
    assert (await client.get(f"/api/v1/audit-logs?date_from={tomorrow}", headers=admin)).json()["total"] == 0
    paged = (await client.get("/api/v1/audit-logs?page_size=1&page=2", headers=admin)).json()
    assert len(paged["items"]) == 1 and paged["total"] >= 2
    assert (await client.get(f"/api/v1/audit-logs?date_from={tomorrow}&date_to={today}",
                             headers=admin)).status_code == 422

    options = (await client.get("/api/v1/audit-logs/filters", headers=admin)).json()
    assert "update_employee" in [a["code"] for a in options["actions"]]
    assert ADMIN[0] in [a["email"] for a in options["actors"]]

    manager = await auth_headers(client, QUANLY, DEV_PASSWORD)
    for path in ("", "/filters", "/verify"):
        assert (await client.get(f"/api/v1/audit-logs{path}", headers=manager)).status_code == 403
    for method in ("post", "put", "patch", "delete"):
        assert (await getattr(client, method)("/api/v1/audit-logs", headers=admin)).status_code == 405

    check = (await client.get("/api/v1/audit-logs/verify", headers=admin)).json()
    assert check["ok"] and check["checked"] >= 2 and check["broken_id"] is None


async def test_audit_log_detects_tampering_and_masks_secrets(client, session_factory):
    admin = await auth_headers(client, *ADMIN)
    emp = await _employee(client, admin)
    async with session_factory() as s:   # sửa thẳng trong CSDL, giả lập người chỉnh trộm
        row_id = (await client.get("/api/v1/audit-logs?action=create_employee", headers=admin)).json()["items"][0]["id"]
        await s.execute(update(AuditLog).where(AuditLog.id == row_id)
                        .values(after={"full_name": "Bị sửa", "password_hash": "abc", "id": emp["id"]}))
        await s.commit()
    check = (await client.get("/api/v1/audit-logs/verify", headers=admin)).json()
    assert check["ok"] is False and check["broken_id"] == row_id
    shown = (await client.get("/api/v1/audit-logs?action=create_employee", headers=admin)).json()["items"][0]
    assert shown["after"]["password_hash"] == "***"
