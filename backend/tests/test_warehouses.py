from tests.conftest import ADMIN, KETOAN, QUANLY, SALES, THUKHO, auth_headers

WH = {"code": "KHO-NL-01", "name": "Kho nguyên liệu", "kind": "raw_material", "description": None, "is_active": True}


async def _create(client, headers, **over):
    return await client.post("/api/v1/warehouses", headers=headers, json={**WH, **over})


async def test_admin_full_crud_warehouse_and_bins(client):
    h = await auth_headers(client, ADMIN[0], ADMIN[1])
    r = await _create(client, h)
    assert r.status_code == 201 and r.json()["bin_count"] == 0
    wid = r.json()["id"]

    r = await client.put(f"/api/v1/warehouses/{wid}", headers=h, json={**WH, "name": "Kho NL (đã sửa)"})
    assert r.status_code == 200 and r.json()["name"] == "Kho NL (đã sửa)"

    b = await client.post(f"/api/v1/warehouses/{wid}/bins", headers=h, json={"code": "A1"})
    assert b.status_code == 201
    bid = b.json()["id"]
    assert (await client.get("/api/v1/warehouses", headers=h)).json()[0]["bin_count"] == 1

    # kho còn kệ thì không xoá được
    assert (await client.delete(f"/api/v1/warehouses/{wid}", headers=h)).status_code == 409
    assert (await client.delete(f"/api/v1/warehouses/{wid}/bins/{bid}", headers=h)).status_code == 204
    assert (await client.delete(f"/api/v1/warehouses/{wid}", headers=h)).status_code == 204
    assert (await client.get("/api/v1/warehouses", headers=h)).json() == []


async def test_duplicate_codes_conflict(client):
    h = await auth_headers(client, ADMIN[0], ADMIN[1])
    wid = (await _create(client, h)).json()["id"]
    assert (await _create(client, h)).status_code == 409
    assert (await client.post(f"/api/v1/warehouses/{wid}/bins", headers=h, json={"code": "A1"})).status_code == 201
    assert (await client.post(f"/api/v1/warehouses/{wid}/bins", headers=h, json={"code": "A1"})).status_code == 409


async def test_invalid_kind_is_422_and_unknown_is_404(client):
    h = await auth_headers(client, ADMIN[0], ADMIN[1])
    assert (await _create(client, h, kind="khong_hop_le")).status_code == 422
    assert (await client.get("/api/v1/warehouses/999/bins", headers=h)).status_code == 404


async def test_bin_must_belong_to_warehouse(client):
    h = await auth_headers(client, ADMIN[0], ADMIN[1])
    w1 = (await _create(client, h)).json()["id"]
    w2 = (await _create(client, h, code="KHO-02")).json()["id"]
    bid = (await client.post(f"/api/v1/warehouses/{w1}/bins", headers=h, json={"code": "A1"})).json()["id"]
    r = await client.delete(f"/api/v1/warehouses/{w2}/bins/{bid}", headers=h)
    assert r.status_code == 404


async def test_view_only_roles_cannot_write(client):
    admin = await auth_headers(client, ADMIN[0], ADMIN[1])
    await _create(client, admin)
    for email in (SALES, KETOAN, QUANLY):  # bản nháp: chỉ warehouse:view
        h = await auth_headers(client, email)
        assert (await client.get("/api/v1/warehouses", headers=h)).status_code == 200
        assert (await _create(client, h, code="KHO-X")).status_code == 403
        assert (await client.delete("/api/v1/warehouses/1", headers=h)).status_code == 403


async def test_warehouse_keeper_has_full_access(client):
    h = await auth_headers(client, THUKHO)
    r = await _create(client, h, code="KHO-TK")
    assert r.status_code == 201
    assert (await client.delete(f"/api/v1/warehouses/{r.json()['id']}", headers=h)).status_code == 204


async def test_warehouse_changes_are_audited(client, session_factory):
    from sqlalchemy import select

    from app.modules.audit.models import AuditLog
    from app.modules.audit.service import verify_chain

    h = await auth_headers(client, ADMIN[0], ADMIN[1])
    wid = (await _create(client, h)).json()["id"]
    await client.put(f"/api/v1/warehouses/{wid}", headers=h, json={**WH, "name": "Doi ten"})
    async with session_factory() as s:
        actions = (await s.scalars(select(AuditLog.action).order_by(AuditLog.id))).all()
        assert "create_warehouse" in actions and "update_warehouse" in actions
        assert await verify_chain(s)
