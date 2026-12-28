"""FR-ERP-15: hồ sơ nhân sự và chứng chỉ tập huấn."""
from datetime import date, timedelta

from sqlalchemy import select

from app.modules.audit.models import AuditLog
from tests.conftest import ADMIN, KETOAN, KTV, QUANLY, SALES, THUKHO, auth_headers

TODAY = date.today()
URL = "/api/v1/hr/employees"


def _day(offset: int) -> str:
    return (TODAY + timedelta(days=offset)).isoformat()


async def _create(client, h, **data):
    body = {"full_name": "Nguyễn Văn A", "position": "intern"} | data
    return await client.post(URL, headers=h, json=body)


async def _account(client, h, email):
    options = (await client.get("/api/v1/hr/account-options", headers=h)).json()
    return next(o for o in options if o["email"] == email)


async def test_create_update_delete_with_audit(client, session_factory):
    h = await auth_headers(client, *ADMIN)
    r = await _create(client, h, full_name="  Trần Thị B  ", phone="+84 912.345.678",
                      email="", specialty="  ", start_date=_day(-30))
    assert r.status_code == 201, r.text
    e = r.json()
    assert (e["full_name"], e["phone"], e["email"], e["specialty"]) == ("Trần Thị B", "0912345678", None, None)
    assert e["code"] == f"NV-{e['id']:03d}" and e["is_active"] and e["certificates"] == []

    r = await client.put(f"{URL}/{e['id']}", headers=h, json={
        "full_name": "Trần Thị B", "position": "worker", "start_date": _day(-30), "end_date": _day(-1)})
    assert r.status_code == 200, r.text
    assert r.json()["position"] == "worker" and r.json()["is_active"] is False and r.json()["phone"] is None

    assert (await client.delete(f"{URL}/{e['id']}", headers=h)).status_code == 204
    assert (await client.get(f"{URL}/{e['id']}", headers=h)).status_code == 404
    async with session_factory() as s:
        actions = list(await s.scalars(
            select(AuditLog.action).where(AuditLog.entity == "employee").order_by(AuditLog.id)))
    assert actions == ["create_employee", "update_employee", "delete_employee"]


async def test_employee_validation(client):
    h = await auth_headers(client, *ADMIN)
    for bad in (
        {"full_name": "   "},
        {"position": "giam_doc"},
        {"phone": "12345"},
        {"email": "khong-phai-email"},
        {"start_date": _day(0), "end_date": _day(-1)},
        {"user_id": 999},
    ):
        r = await _create(client, h, **bad)
        assert r.status_code == 422, (bad, r.text)
    assert (await client.get(URL, headers=h)).json() == []


async def test_one_account_per_employee(client):
    h = await auth_headers(client, *ADMIN)
    ktv = await _account(client, h, KTV)
    assert ktv["employee_id"] is None
    first = await _create(client, h, user_id=ktv["id"])
    assert first.status_code == 201, first.text
    assert first.json()["user_email"] == KTV and first.json()["user_active"] is True
    assert (await _account(client, h, KTV))["employee_id"] == first.json()["id"]
    assert (await _create(client, h, user_id=ktv["id"])).status_code == 409
    # lưu lại chính hồ sơ đó thì không bị báo trùng
    r = await client.put(f"{URL}/{first.json()['id']}", headers=h, json={
        "full_name": "A", "position": "intern", "user_id": ktv["id"]})
    assert r.status_code == 200, r.text


async def test_certificates_and_status(client, session_factory):
    h = await auth_headers(client, *ADMIN)
    eid = (await _create(client, h)).json()["id"]
    url = f"{URL}/{eid}/certificates"

    for bad in (
        {"cert_type": "other", "issued_date": _day(-1)},                                # thiếu tên
        {"cert_type": "gacp_who", "issued_date": _day(1)},                              # cấp ở tương lai
        {"cert_type": "gacp_who", "issued_date": _day(-1), "expiry_date": _day(-1)},    # hạn không sau ngày cấp
        {"cert_type": "bang_lai", "issued_date": _day(-1)},
    ):
        assert (await client.post(url, headers=h, json=bad)).status_code == 422, bad

    for kind, expiry in (("food_safety", -1), ("food_safety", 0), ("gacp_who", 60), ("gacp_who", 61)):
        r = await client.post(url, headers=h, json={
            "cert_type": kind, "issued_date": _day(-400), "expiry_date": _day(expiry)})
        assert r.status_code == 201, r.text
    r = await client.post(url, headers=h, json={
        "cert_type": "other", "name": "PCCC", "issued_date": _day(0), "certificate_no": "  "})
    certs = r.json()["certificates"]
    assert [c["status"] for c in certs] == ["valid", "valid", "expiring", "expiring", "expired"]
    assert certs[0]["name"] == "PCCC" and certs[0]["certificate_no"] is None

    cid = certs[-1]["id"]
    r = await client.put(f"/api/v1/hr/certificates/{cid}", headers=h, json={
        "cert_type": "food_safety", "issued_date": _day(-10), "expiry_date": _day(400)})
    assert r.status_code == 200, r.text
    assert next(c for c in r.json()["certificates"] if c["id"] == cid)["status"] == "valid"

    r = await client.delete(f"/api/v1/hr/certificates/{cid}", headers=h)
    assert r.status_code == 200 and len(r.json()["certificates"]) == 4
    assert (await client.delete(f"/api/v1/hr/certificates/{cid}", headers=h)).status_code == 404
    async with session_factory() as s:
        actions = set(await s.scalars(select(AuditLog.action).where(AuditLog.entity == "employee_certificate")))
    assert actions == {"create_certificate", "update_certificate", "delete_certificate"}
    # xóa hồ sơ nhập nhầm thì chứng chỉ đi theo
    assert (await client.delete(f"{URL}/{eid}", headers=h)).status_code == 204
    assert (await client.delete(f"/api/v1/hr/certificates/{certs[0]['id']}", headers=h)).status_code == 404


async def test_permissions(client):
    h = await auth_headers(client, *ADMIN)
    ktv_id = (await _account(client, h, KTV))["id"]
    own = (await _create(client, h, full_name="KTV", position="farm_technician", user_id=ktv_id)).json()
    other = (await _create(client, h, full_name="Người khác", phone="0912345678")).json()

    for email in (THUKHO, SALES):   # không có quyền nhân sự
        hh = await auth_headers(client, email)
        assert (await client.get(URL, headers=hh)).status_code == 403
    for email in (QUANLY, KETOAN):  # xem được, không sửa được
        hh = await auth_headers(client, email)
        assert len((await client.get(URL, headers=hh)).json()) == 2
        assert (await _create(client, hh)).status_code == 403
        assert (await client.delete(f"{URL}/{other['id']}", headers=hh)).status_code == 403
        assert (await client.get("/api/v1/hr/account-options", headers=hh)).status_code == 403

    hh = await auth_headers(client, KTV)   # chỉ thấy hồ sơ của mình
    assert [e["id"] for e in (await client.get(URL, headers=hh)).json()] == [own["id"]]
    assert (await client.get(f"{URL}/{own['id']}", headers=hh)).status_code == 200
    assert (await client.get(f"{URL}/{other['id']}", headers=hh)).status_code == 404
    client.cookies.clear()
    assert (await client.get(URL)).status_code == 401
