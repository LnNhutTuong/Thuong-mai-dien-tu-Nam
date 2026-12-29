"""FR-ERP-17: cảnh báo IoT / camera AI tự sinh phiếu việc cho KTV đang trực, kèm hạn xử lý."""
from datetime import datetime

import pytest
from sqlalchemy import select

from app.core.config import settings
from app.modules.attendance import service as attendance
from app.modules.audit.models import AuditLog
from app.modules.audit.service import verify_chain
from app.modules.farm_tasks import service
from app.modules.farm_tasks.models import FarmTask
from tests.conftest import ADMIN, KETOAN, KTV, QUANLY, SALES, THUKHO, auth_headers

HOOK = "/api/v1/erp/iot-alerts/webhook"
URL = "/api/v1/farm-tasks"
ATT = "/api/v1/attendance"
KEY = {"X-IoT-Key": "khoa-thu-cho-test-0123456789"}
DAY = "2026-12-29"


def vn(text: str) -> datetime:
    return datetime.fromisoformat(f"{text}+07:00")


@pytest.fixture(autouse=True)
def _config(monkeypatch):
    monkeypatch.setattr(settings, "iot_webhook_key", KEY["X-IoT-Key"])
    monkeypatch.setattr(settings, "seed_dev_users", True)


@pytest.fixture
def clock(monkeypatch):
    """Đặt giờ hiện tại cho cả chấm công và phiếu việc (giờ Việt Nam)."""
    now = {"value": vn(f"{DAY}T08:00")}

    def utc():
        return now["value"].astimezone(service.timezone.utc)

    monkeypatch.setattr(service, "now_utc", utc)
    monkeypatch.setattr(attendance, "now_utc", utc)

    def set_time(text: str):
        now["value"] = vn(text)

    return set_time


async def _employee(client, admin, name: str, email: str | None = None, position="farm_technician") -> int:
    body = {"full_name": name, "position": position}
    if email:
        options = (await client.get("/api/v1/hr/account-options", headers=admin)).json()
        body["user_id"] = next(o["id"] for o in options if o["email"] == email)
    r = await client.post("/api/v1/hr/employees", headers=admin, json=body)
    assert r.status_code == 201, r.text
    return r.json()["id"]


async def _on_shift(client, manager, employee_id: int, shift="morning"):
    r = await client.post(f"{ATT}/assignments", headers=manager, json={
        "employee_id": employee_id, "shift_code": shift, "date_from": DAY})
    assert r.status_code == 201, r.text


async def _present(client, manager, employee_id: int, at=f"{DAY}T07:00:00+07:00"):
    """Quản lý nhập tay một lần chấm vào còn mở."""
    r = await client.post(f"{ATT}/records", headers=manager, json={
        "employee_id": employee_id, "check_in_at": at, "check_out_at": None, "note": "test"})
    assert r.status_code == 201, r.text


async def _alert(client, **data):
    body = {"alert_type": "co2_high", "location": "Dãy 1", "value": 1250, "unit": "ppm"} | data
    return await client.post(HOOK, headers=KEY, json=body)


async def _tasks(client, headers, state="active"):
    r = await client.get(URL, headers=headers, params={"state": state})
    assert r.status_code == 200, r.text
    return r.json()


async def test_webhook_requires_key(client, clock, monkeypatch):
    body = {"alert_type": "co2_high"}
    assert (await client.post(HOOK, json=body)).status_code == 401
    assert (await client.post(HOOK, headers={"X-IoT-Key": "sai"}, json=body)).status_code == 401
    # Khóa sai thì không soát dữ liệu, tránh lộ mẫu
    assert (await client.post(HOOK, headers={"X-IoT-Key": "sai"}, json={})).status_code == 401
    monkeypatch.setattr(settings, "iot_webhook_key", "")
    assert (await client.post(HOOK, headers={"X-IoT-Key": ""}, json=body)).status_code == 503


async def test_bad_payload_rejected(client, clock):
    assert (await _alert(client, alert_type="khong_co")).status_code == 422
    assert (await _alert(client, severity="sieu_khan")).status_code == 422
    assert (await _alert(client, location="x" * 101)).status_code == 422


async def test_alert_goes_to_present_technician_on_shift(client, clock, session_factory):
    admin = await auth_headers(client, *ADMIN)
    absent = await _employee(client, admin, "An Vắng")   # có lịch nhưng chưa tới
    here = await _employee(client, admin, "Bình Có Mặt", KTV)
    keeper = await _employee(client, admin, "Chi Thủ Kho", position="warehouse_keeper")
    manager = await auth_headers(client, QUANLY)
    for employee_id in (absent, here, keeper):
        await _on_shift(client, manager, employee_id)
    await _present(client, manager, here)
    await _present(client, manager, keeper)

    r = await _alert(client)
    assert r.status_code == 201, r.text
    out = r.json()
    assert out["code"] == "PV-20261229-001" and out["created"] is True
    assert out["assignee_name"] == "Bình Có Mặt"
    assert datetime.fromisoformat(out["due_at"]) == vn(f"{DAY}T10:00")   # thường: 2 giờ

    task = (await _tasks(client, manager))["items"][0]
    assert task["severity"] == "normal" and task["status"] == "open" and task["source"] == "thingsboard"
    async with session_factory() as s:
        actions = list(await s.scalars(select(AuditLog.action).where(AuditLog.entity == "farm_task")))
        assert actions == ["create_farm_task"]
        assert await verify_chain(s)


async def test_urgent_by_type_and_thingsboard_severity(client, clock):
    mold = (await _alert(client, alert_type="mold_detected", location="Dãy 4", value=None,
                         source="camera_ai")).json()
    assert datetime.fromisoformat(mold["due_at"]) == vn(f"{DAY}T08:30")
    critical = (await _alert(client, location="Dãy 2", severity="CRITICAL")).json()
    assert datetime.fromisoformat(critical["due_at"]) == vn(f"{DAY}T08:30")
    calm = (await _alert(client, alert_type="mold_detected", location="Dãy 5", severity="MINOR")).json()
    assert datetime.fromisoformat(calm["due_at"]) == vn(f"{DAY}T10:00")
    manager = await auth_headers(client, QUANLY)
    items = (await _tasks(client, manager))["items"]
    assert [i["severity"] for i in items] == ["urgent", "urgent", "normal"]


async def test_nobody_on_duty_leaves_unassigned_and_technician_can_take_it(client, clock):
    admin = await auth_headers(client, *ADMIN)
    me = await _employee(client, admin, "Lê Văn Kỹ", KTV)
    out = (await _alert(client)).json()
    assert out["assignee_name"] is None
    ktv = await auth_headers(client, KTV)
    listed = await _tasks(client, ktv)
    assert listed["my_employee_id"] == me and listed["can_manage"] is False
    task_id = listed["items"][0]["id"]
    r = await client.post(f"{URL}/{task_id}/start", headers=ktv)
    assert r.status_code == 200, r.text
    assert r.json()["assignee_id"] == me and r.json()["status"] == "in_progress"
    assert (await client.post(f"{URL}/{task_id}/start", headers=ktv)).status_code == 409


async def test_repeated_alert_is_merged_until_closed(client, clock):
    first = (await _alert(client, location="Dãy  1")).json()
    clock(f"{DAY}T08:10")
    again = await _alert(client, location="dãy 1", value=1400)
    assert again.status_code == 200 and again.json() == first | {"created": False}
    manager = await auth_headers(client, QUANLY)
    task = (await _tasks(client, manager))["items"][0]
    assert task["occurrences"] == 2 and task["value"] == 1400
    # Nặng lên khẩn: siết hạn còn 30 phút kể từ lúc này
    third = (await _alert(client, severity="urgent")).json()
    assert datetime.fromisoformat(third["due_at"]) == vn(f"{DAY}T08:40")
    # Khác vị trí là phiếu khác
    assert (await _alert(client, location="Dãy 2")).json()["created"] is True

    r = await client.post(f"{URL}/{task['id']}/complete", headers=manager, json={"note": "Đã mở quạt"})
    assert r.status_code == 200, r.text
    clock(f"{DAY}T09:00")
    fresh = (await _alert(client)).json()
    assert fresh["created"] is True and fresh["code"] != first["code"]


async def test_work_is_shared_between_technicians(client, clock):
    admin = await auth_headers(client, *ADMIN)
    a = await _employee(client, admin, "KTV A")
    b = await _employee(client, admin, "KTV B")
    manager = await auth_headers(client, QUANLY)
    for employee_id in (a, b):
        await _on_shift(client, manager, employee_id)
    names = [(await _alert(client, location=f"Dãy {i}")).json()["assignee_name"] for i in (1, 2, 3)]
    assert names == ["KTV A", "KTV B", "KTV A"]


async def test_present_technician_beats_scheduled_but_absent(client, clock):
    admin = await auth_headers(client, *ADMIN)
    absent = await _employee(client, admin, "Có lịch")
    walk_in = await _employee(client, admin, "Đang ở trại")
    manager = await auth_headers(client, QUANLY)
    await _on_shift(client, manager, absent)
    await _present(client, manager, walk_in)
    assert (await _alert(client)).json()["assignee_name"] == "Đang ở trại"


async def test_permissions_and_closing(client, clock):
    admin = await auth_headers(client, *ADMIN)
    mine = await _employee(client, admin, "Lê Văn Kỹ", KTV)
    other = await _employee(client, admin, "Người Khác")
    manager = await auth_headers(client, QUANLY)
    await _on_shift(client, manager, other)
    await _alert(client)
    task_id = (await _tasks(client, manager))["items"][0]["id"]

    for email in (SALES, THUKHO):   # không có quyền xem nhân sự
        outsider = await auth_headers(client, email)
        assert (await client.get(URL, headers=outsider)).status_code == 403

    ktv = await auth_headers(client, KTV)
    assert (await _tasks(client, ktv))["items"] == []   # việc của người khác thì không thấy
    assert (await client.post(f"{URL}/{task_id}/start", headers=ktv)).status_code == 403
    assert (await client.post(f"{URL}/{task_id}/complete", headers=ktv,
                              json={"note": "x"})).status_code == 403
    assert (await client.post(f"{URL}/{task_id}/assign", headers=ktv,
                              json={"employee_id": mine})).status_code == 403
    assert (await client.post(f"{URL}/{task_id}/cancel", headers=ktv, json={"note": "x"})).status_code == 403
    assert (await client.get(f"{URL}/assignees", headers=ktv)).status_code == 403

    manager = await auth_headers(client, QUANLY)
    people = (await client.get(f"{URL}/assignees", headers=manager)).json()
    assert people[0]["id"] == other and people[0]["on_duty"] is True
    r = await client.post(f"{URL}/{task_id}/assign", headers=manager, json={"employee_id": mine})
    assert r.status_code == 200 and r.json()["assignee_id"] == mine

    ktv = await auth_headers(client, KTV)
    assert (await client.post(f"{URL}/{task_id}/start", headers=ktv)).status_code == 200
    assert (await client.post(f"{URL}/{task_id}/complete", headers=ktv,
                              json={"note": "   "})).status_code == 422
    clock(f"{DAY}T09:15")
    r = await client.post(f"{URL}/{task_id}/complete", headers=ktv, json={"note": "Đã xử lý"})
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "done" and datetime.fromisoformat(r.json()["closed_at"]) == vn(f"{DAY}T09:15")
    assert (await client.post(f"{URL}/{task_id}/complete", headers=ktv,
                              json={"note": "lại"})).status_code == 409
    done = await _tasks(client, ktv, "closed")
    assert [t["result_note"] for t in done["items"]] == ["Đã xử lý"]


async def test_view_permission_alone_cannot_claim(client, clock):
    """Kế toán / QC có quyền xem nhân sự nhưng không được tự nhận rồi đóng phiếu."""
    admin = await auth_headers(client, *ADMIN)
    accountant = await _employee(client, admin, "Kế Toán", KETOAN, position="accountant_qc")
    await _alert(client, alert_type="mold_detected")
    ketoan = await auth_headers(client, KETOAN)
    listed = await _tasks(client, ketoan)
    assert listed["can_claim"] is False
    task_id = listed["items"][0]["id"]
    assert (await client.post(f"{URL}/{task_id}/start", headers=ketoan)).status_code == 403
    assert (await client.post(f"{URL}/{task_id}/complete", headers=ketoan,
                              json={"note": "x"})).status_code == 403
    # Được quản lý giao đích danh thì vẫn làm được
    manager = await auth_headers(client, QUANLY)
    r = await client.post(f"{URL}/{task_id}/assign", headers=manager, json={"employee_id": accountant})
    assert r.status_code == 200, r.text
    ketoan = await auth_headers(client, KETOAN)
    assert (await client.post(f"{URL}/{task_id}/start", headers=ketoan)).status_code == 200


async def test_cancel_false_alarm(client, clock, session_factory):
    await _alert(client)
    manager = await auth_headers(client, QUANLY)
    task_id = (await _tasks(client, manager))["items"][0]["id"]
    r = await client.post(f"{URL}/{task_id}/cancel", headers=manager, json={"note": "Cảm biến lỗi"})
    assert r.status_code == 200 and r.json()["status"] == "cancelled"
    async with session_factory() as s:
        task = await s.get(FarmTask, task_id)
        assert task.closed_by is not None


async def test_simulate_only_in_development(client, clock, monkeypatch):
    manager = await auth_headers(client, QUANLY)
    body = {"alert_type": "ro_water_low", "location": "Bồn RO", "value": 18, "unit": "%"}
    r = await client.post(f"{URL}/simulate", headers=manager, json=body)
    assert r.status_code == 201, r.text
    listed = await _tasks(client, manager)
    assert listed["can_simulate"] is True and listed["items"][0]["source"] == "simulated"
    ktv = await auth_headers(client, KTV)
    assert (await client.post(f"{URL}/simulate", headers=ktv, json=body)).status_code == 403
    monkeypatch.setattr(settings, "seed_dev_users", False)
    manager = await auth_headers(client, QUANLY)
    assert (await client.post(f"{URL}/simulate", headers=manager, json=body)).status_code == 403
    assert (await _tasks(client, manager))["can_simulate"] is False
