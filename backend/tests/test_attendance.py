"""FR-ERP-16: phân ca trực và chấm công bằng QR (xác thực Wi-Fi trại hoặc GPS)."""
from datetime import datetime, timedelta

import pytest
from sqlalchemy import select

from app.modules.attendance import service
from app.modules.audit.models import AuditLog
from app.modules.audit.service import verify_chain
from tests.conftest import ADMIN, KETOAN, KTV, QUANLY, SALES, THUKHO, auth_headers

URL = "/api/v1/attendance"
DAY = "2026-12-28"
FARM = (10.3800, 105.4400)


def vn(text: str) -> datetime:
    return datetime.fromisoformat(f"{text}+07:00")


@pytest.fixture
def clock(monkeypatch):
    """Đặt giờ hiện tại cho phần chấm công (giờ Việt Nam)."""
    now = {"value": vn(f"{DAY}T05:50")}
    monkeypatch.setattr(service, "now_utc", lambda: now["value"].astimezone(service.timezone.utc))

    def set_time(text: str):
        now["value"] = vn(text)

    return set_time


async def _employee(client, admin, email: str | None, name: str, **extra) -> int:
    body = {"full_name": name, "position": "farm_technician"} | extra
    if email:
        options = (await client.get("/api/v1/hr/account-options", headers=admin)).json()
        body["user_id"] = next(o["id"] for o in options if o["email"] == email)
    r = await client.post("/api/v1/hr/employees", headers=admin, json=body)
    assert r.status_code == 201, r.text
    return r.json()["id"]


async def _configure(client, h, **data):
    body = {
        "public_url": "http://localhost:3000/", "latitude": FARM[0], "longitude": FARM[1], "radius_m": 100,
        "wifi_networks": "", "shift_times": {
            "morning": {"start": "06:00", "end": "14:00"},
            "afternoon": {"start": "14:00", "end": "22:00"},
            "night": {"start": "22:00", "end": "06:00"},
        },
    } | data
    return await client.put(f"{URL}/settings", headers=h, json=body)


async def _setup(client):
    """Quản lý khai điểm chấm công; KTV có hồ sơ gắn tài khoản. Trả header và mã QR."""
    admin = await auth_headers(client, *ADMIN)
    employee_id = await _employee(client, admin, KTV, "Lê Văn Kỹ")
    manager = await auth_headers(client, QUANLY)
    r = await _configure(client, manager)
    assert r.status_code == 200, r.text
    token = r.json()["qr_token"]
    ktv = await auth_headers(client, KTV)
    return admin, manager, ktv, employee_id, token


def _at_farm(token: str, **extra) -> dict:
    return {"token": token, "latitude": FARM[0], "longitude": FARM[1], "accuracy": 15} | extra


async def _assign(client, h, employee_id, shift="morning", date_from=DAY, date_to=None):
    return await client.post(f"{URL}/assignments", headers=h, json={
        "employee_id": employee_id, "shift_code": shift, "date_from": date_from, "date_to": date_to})


async def _schedule(client, h, date_from=DAY, date_to="2026-12-31"):
    r = await client.get(f"{URL}/schedule", headers=h, params={"date_from": date_from, "date_to": date_to})
    assert r.status_code == 200, r.text
    return r.json()


async def _records(client, h):
    r = await client.get(f"{URL}/records", headers=h,
                         params={"date_from": "2026-12-20", "date_to": "2026-12-31"})
    assert r.status_code == 200, r.text
    return r.json()


async def test_only_manager_touches_settings_and_schedule(client, clock):
    admin, manager, ktv, employee_id, token = await _setup(client)
    for email in (KTV, THUKHO, SALES, KETOAN):
        h = await auth_headers(client, email)
        assert (await client.get(f"{URL}/settings", headers=h)).status_code == 403
        assert (await client.get(f"{URL}/employees", headers=h)).status_code == 403
        assert (await _assign(client, h, employee_id)).status_code == 403
        assert (await client.post(f"{URL}/records", headers=h, json={
            "employee_id": employee_id, "check_in_at": f"{DAY}T01:00+07:00", "note": "x"})).status_code == 403
    for h in (admin, manager):
        r = await client.get(f"{URL}/settings", headers=h)
        assert r.status_code == 200 and r.json()["qr_token"] == token
        assert r.json()["public_url"] == "http://localhost:3000"

    assert (await _configure(client, manager, wifi_networks="0.0.0.0/0")).status_code == 422
    assert (await _configure(client, manager, wifi_networks="nha toi")).status_code == 422
    assert (await _configure(client, manager, longitude=None)).status_code == 422

    r = await client.post(f"{URL}/settings/rotate-qr", headers=manager)
    assert r.status_code == 200 and r.json()["qr_token"] != token
    # tem cũ hết dùng
    r = await client.post(f"{URL}/me/check-in", headers=ktv, json=_at_farm(token))
    assert r.status_code == 422 and "Mã QR không đúng" in r.json()["detail"]


async def test_schedule_range_night_shift_and_left_employee(client, clock):
    admin, manager, ktv, employee_id, _ = await _setup(client)
    other = await _employee(client, admin, None, "Trần Thị Nghỉ", end_date="2026-12-29")

    r = await _assign(client, manager, employee_id, "night", DAY, "2026-12-30")
    assert r.json() == {"created": 3, "skipped": 0}
    r = await _assign(client, manager, employee_id, "night", "2026-12-30", "2026-12-31")
    assert r.json() == {"created": 1, "skipped": 1}
    assert (await _assign(client, manager, employee_id, "night", DAY, "2027-03-01")).status_code == 422
    assert (await _assign(client, manager, employee_id, "night", DAY, "2026-12-01")).status_code == 422
    r = await _assign(client, manager, other, "morning", DAY, "2026-12-30")
    assert r.status_code == 422 and "nghỉ việc" in r.json()["detail"]
    assert (await _assign(client, manager, other, "morning")).status_code == 201

    rows = await _schedule(client, manager)
    night = next(a for a in rows if a["shift_code"] == "night")
    assert night["start_at"].startswith("2026-12-28T15:00") and night["end_at"].startswith("2026-12-28T23:00")
    # KTV chỉ thấy lịch của mình
    assert {a["employee_id"] for a in await _schedule(client, ktv)} == {employee_id}
    assert len(rows) == 5

    assert (await client.delete(f"{URL}/assignments/{night['id']}", headers=manager)).status_code == 204
    assert len(await _schedule(client, manager)) == 4


async def test_check_in_out_by_gps(client, clock, session_factory):
    admin, manager, ktv, employee_id, token = await _setup(client)
    assert (await _assign(client, manager, employee_id)).status_code == 201
    check_in = f"{URL}/me/check-in"

    r = await client.post(check_in, headers=ktv, json={"token": "sai-ma-ô"})
    assert r.status_code == 422 and "Mã QR" in r.json()["detail"]
    r = await client.post(check_in, headers=ktv, json={"token": token})
    assert r.status_code == 422 and "Không lấy được vị trí" in r.json()["detail"]
    r = await client.post(check_in, headers=ktv, json=_at_farm(token, accuracy=800))
    assert r.status_code == 422 and "chính xác" in r.json()["detail"]
    r = await client.post(check_in, headers=ktv, json=_at_farm(token, latitude=10.39))
    assert r.status_code == 422 and "cách điểm chấm công khoảng 1112 m" in r.json()["detail"]

    clock(f"{DAY}T06:12")
    r = await client.post(check_in, headers=ktv, json=_at_farm(token, latitude=10.3803))
    assert r.status_code == 201, r.text
    record = r.json()
    assert (record["shift_code"], record["late_minutes"], record["check_in_method"]) == ("morning", 12, "gps")
    assert 30 <= record["check_in_distance_m"] <= 40 and record["work_date"] == DAY
    r = await client.post(check_in, headers=ktv, json=_at_farm(token))
    assert r.status_code == 409 and "06:12" in r.json()["detail"]
    r = await client.delete(f"{URL}/assignments/{(await _schedule(client, manager))[0]['id']}", headers=manager)
    assert r.status_code == 409

    # ra ăn trưa rồi vào lại: đi trễ chỉ tính lần đầu, về sớm chỉ tính lần ra cuối
    clock(f"{DAY}T11:00")
    r = await client.post(f"{URL}/me/check-out", headers=ktv, json=_at_farm(token))
    assert r.status_code == 200 and r.json()["early_minutes"] == 180
    assert (await client.post(f"{URL}/me/check-out", headers=ktv, json=_at_farm(token))).status_code == 409
    clock(f"{DAY}T11:30")
    assert (await client.post(check_in, headers=ktv, json=_at_farm(token))).status_code == 201
    clock(f"{DAY}T13:45")
    assert (await client.post(f"{URL}/me/check-out", headers=ktv, json=_at_farm(token))).status_code == 200
    second, first = await _records(client, manager)
    assert (first["late_minutes"], first["early_minutes"]) == (12, None)
    assert (second["late_minutes"], second["early_minutes"]) == (None, 15)

    async with session_factory() as s:
        actions = list(await s.scalars(select(AuditLog.action).where(AuditLog.entity == "attendance")))
        assert actions == ["check_in", "check_out", "check_in", "check_out"]
        assert await verify_chain(s)

    r = await client.delete(f"/api/v1/hr/employees/{employee_id}", headers=admin)
    assert r.status_code == 409 and "chấm công" in r.json()["detail"]


async def test_farm_wifi_and_accounts_without_hr_permission(client, clock):
    admin, manager, ktv, employee_id, token = await _setup(client)
    keeper = await auth_headers(client, THUKHO)
    me = (await client.get(f"{URL}/me", headers=keeper)).json()
    assert me["employee"] is None and not me["can_manage"]
    r = await client.post(f"{URL}/me/check-in", headers=keeper, json=_at_farm(token))
    assert r.status_code == 422 and "chưa gắn" in r.json()["detail"]

    await _employee(client, admin, THUKHO, "Kho Văn Thủ")
    keeper = await auth_headers(client, THUKHO)
    manager = await auth_headers(client, QUANLY)
    # chỉ khai Wi-Fi: máy thử có IP 127.0.0.1
    r = await _configure(client, manager, latitude=None, longitude=None, wifi_networks="192.168.1.0/24")
    assert r.status_code == 200 and r.json()["your_ip"] == "127.0.0.1"
    keeper = await auth_headers(client, THUKHO)
    r = await client.post(f"{URL}/me/check-in", headers=keeper, json=_at_farm(token))
    assert r.status_code == 422 and "Wi-Fi" in r.json()["detail"]

    manager = await auth_headers(client, QUANLY)
    assert (await _configure(client, manager, wifi_networks="192.168.1.0/24 127.0.0.1")).status_code == 200
    keeper = await auth_headers(client, THUKHO)
    r = await client.post(f"{URL}/me/check-in", headers=keeper, json={"token": token})
    assert r.status_code == 201, r.text
    assert (r.json()["check_in_method"], r.json()["shift_code"]) == ("wifi", None)
    me = (await client.get(f"{URL}/me", headers=keeper)).json()
    assert me["open_record"]["id"] == r.json()["id"]
    # không có quyền nhân sự thì không xem được bảng công chung
    params = {"date_from": DAY, "date_to": DAY}
    assert (await client.get(f"{URL}/records", headers=keeper, params=params)).status_code == 403


async def test_forgotten_check_out_then_manager_fixes(client, clock, session_factory):
    admin, manager, ktv, employee_id, token = await _setup(client)
    await _assign(client, manager, employee_id, "morning", DAY, "2026-12-29")
    assert (await client.post(f"{URL}/me/check-in", headers=ktv, json=_at_farm(token))).status_code == 201

    clock("2026-12-29T05:55")
    r = await client.post(f"{URL}/me/check-out", headers=ktv, json=_at_farm(token))
    assert r.status_code == 409 and "quá 16 giờ" in r.json()["detail"]
    r = await client.post(f"{URL}/me/check-in", headers=ktv, json=_at_farm(token))
    assert r.status_code == 201, r.text
    new, old = await _records(client, manager)
    assert old["missing_checkout"] and old["check_out_at"] is None and new["work_date"] == "2026-12-29"

    url = f"{URL}/records/{old['id']}"
    body = {"check_in_at": old["check_in_at"], "check_out_at": f"{DAY}T14:05+07:00", "note": "  "}
    assert (await client.put(url, headers=manager, json=body)).status_code == 422
    r = await client.put(url, headers=manager, json=body | {"note": "Quên chấm ra"})
    assert r.status_code == 200, r.text
    fixed = r.json()
    assert (fixed["check_in_method"], fixed["check_out_method"]) == ("gps", "manual")
    assert (fixed["early_minutes"], fixed["missing_checkout"], fixed["adjusted"]) == (0, False, True)

    async with session_factory() as s:
        row = await s.scalar(select(AuditLog).where(AuditLog.action == "update_attendance"))
        assert row.before["check_out_at"] is None and row.after["note"] == "Quên chấm ra"


async def test_manual_record_rules(client, clock):
    admin, manager, ktv, employee_id, _ = await _setup(client)
    await _assign(client, manager, employee_id, "morning", "2026-12-27")

    async def add(start, end, note="Điện thoại hết pin"):
        return await client.post(f"{URL}/records", headers=manager, json={
            "employee_id": employee_id, "check_in_at": start, "check_out_at": end, "note": note})

    clock(f"{DAY}T12:00")
    r = await add("2026-12-27T06:20+07:00", "2026-12-27T14:00+07:00")
    assert r.status_code == 201, r.text
    assert (r.json()["shift_code"], r.json()["late_minutes"], r.json()["early_minutes"]) == ("morning", 20, 0)
    assert (await add("2026-12-27T08:00+07:00", "2026-12-27T09:00+07:00")).status_code == 409
    assert (await add("2026-12-27T06:20+07:00", None)).status_code == 409
    assert (await add(f"{DAY}T13:00+07:00", None)).status_code == 422
    assert (await add("2026-12-27T15:00+07:00", "2026-12-27T14:30+07:00")).status_code == 422
    assert (await add("2026-12-26T01:00+07:00", "2026-12-27T02:00+07:00")).status_code == 422
    assert (await add("2026-12-27T15:00", None)).status_code == 422   # thiếu múi giờ
    assert (await add(f"{DAY}T06:00+07:00", None)).status_code == 201
    assert (await add(f"{DAY}T08:00+07:00", None)).status_code == 409   # đang có lần chưa chấm ra
    assert (await client.put(f"{URL}/records/999999", headers=manager, json={
        "check_in_at": f"{DAY}T06:00+07:00", "note": "x"})).status_code == 404
