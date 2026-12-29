"""FR-ERP-10: chưa lập phiếu xuất kho thì không xuất kho được."""
from unittest.mock import patch

from sqlalchemy import select

from app.core.config import Settings, settings
from app.modules.audit.models import AuditLog
from tests.conftest import ADMIN, KTV, THUKHO, auth_headers
from tests.test_order_reserve import _order
from tests.test_ship_scan import _act, _scan, _two_lots


def _note_url(order):
    return f"/api/v1/admin/orders/{order['id']}/issue-note"


def test_note_is_required_unless_turned_off(monkeypatch):
    monkeypatch.delenv("REQUIRE_ISSUE_NOTE", raising=False)
    assert Settings(_env_file=None).require_issue_note is True
    assert Settings(require_issue_note="").require_issue_note is True
    assert Settings(require_issue_note="false").require_issue_note is False


async def test_shipping_waits_for_the_note_and_the_note_waits_for_the_scan(client, session_factory, monkeypatch):
    monkeypatch.setattr(settings, "require_ship_scan", True)
    monkeypatch.setattr(settings, "require_issue_note", True)
    h, _, order, codes = await _two_lots(client)

    r = await client.post(_note_url(order), headers=h)
    assert r.status_code == 422 and "Đã xác nhận" in r.json()["detail"]  # đơn còn mới tạo
    assert (await _act(client, h, order, "confirm")).status_code == 200

    r = await client.post(_note_url(order), headers=h)
    assert r.status_code == 422 and "Chưa quét mã" in r.json()["detail"]
    for code in codes[:2]:
        assert (await _scan(client, h, order, code)).status_code == 200

    r = await client.get(_note_url(order), headers=h)
    assert r.json()["required"] and not r.json()["ready"] and r.json()["issued_at"] is None
    r = await _act(client, h, order, "ship")
    assert r.status_code == 422 and "phiếu xuất kho" in r.json()["detail"], r.text

    r = await client.post(_note_url(order), headers=h)
    assert r.status_code == 200, r.text
    note = r.json()
    assert note["ready"] and note["issued_by"] and note["note_no"] == "PXK-" + order["order_code"][4:]
    assert [x["lot_code"] for x in note["lines"]] == codes[:2]
    # in lại không đổi giờ lập, không ghi thêm nhật ký
    again = (await client.post(_note_url(order), headers=h)).json()
    assert again["issued_at"].rstrip("Z") == note["issued_at"].rstrip("Z")  # SQLite bỏ múi giờ khi đọc lại

    assert (await _act(client, h, order, "ship")).status_code == 200
    after = (await client.get(_note_url(order), headers=h)).json()
    assert after["ready"] and after["issued_at"] == again["issued_at"] and len(after["lines"]) == 2
    assert (await client.post(_note_url(order), headers=h)).status_code == 422  # đã xuất thì không lập lại
    async with session_factory() as db:
        logs = (await db.scalars(select(AuditLog).where(AuditLog.action == "create_issue_note"))).all()
    assert len(logs) == 1


async def test_note_can_be_turned_off(client):
    h, _, order, _ = await _two_lots(client)
    assert (await _act(client, h, order, "confirm")).status_code == 200
    assert not (await client.get(_note_url(order), headers=h)).json()["required"]
    assert (await _act(client, h, order, "ship")).status_code == 200


async def test_warehouse_keeper_makes_the_note(client, monkeypatch):
    monkeypatch.setattr(settings, "require_issue_note", True)
    h, _, order, _ = await _two_lots(client)
    assert (await _act(client, h, order, "confirm")).status_code == 200

    ktv = await auth_headers(client, KTV)
    assert (await client.post(_note_url(order), headers=ktv)).status_code == 403
    keeper = await auth_headers(client, THUKHO)
    assert (await client.post(_note_url(order), headers=keeper)).status_code == 200
    assert (await _act(client, keeper, order, "ship")).status_code == 403


async def test_note_goes_stale_when_orders_are_merged(client, monkeypatch):
    monkeypatch.setattr(settings, "require_issue_note", True)
    h, p, first, _ = await _two_lots(client, quantity=3)
    second = (await _order(client, h, (p["id"], 1))).json()
    assert (await _act(client, h, first, "confirm")).status_code == 200
    assert (await client.post(_note_url(first), headers=h)).json()["ready"]

    r = await client.post("/api/v1/orders/merge", headers=h, json={"order_ids": [first["id"], second["id"]]})
    assert r.status_code == 200, r.text
    merged = r.json()
    assert not (await client.get(_note_url(merged), headers=h)).json()["ready"]
    # đơn gộp có thể quay về "Mới tạo", xác nhận lại rồi mới lập phiếu được
    if merged["status"] == "pending":
        assert (await _act(client, h, merged, "confirm")).status_code == 200
    r = await _act(client, h, merged, "ship")
    assert r.status_code == 422 and "phiếu xuất kho" in r.json()["detail"], r.text
    assert (await client.post(_note_url(merged), headers=h)).json()["ready"]
    assert (await _act(client, h, merged, "ship")).status_code == 200


async def test_carrier_shipment_also_waits_for_the_note(client, monkeypatch):
    monkeypatch.setattr(settings, "require_issue_note", True)
    monkeypatch.setattr(settings, "ghtk_api_token", "")  # vận đơn giả lập, không gọi ra ngoài
    h, _, order, _ = await _two_lots(client)
    r = await client.patch(f"/api/v1/orders/{order['id']}/recipient", headers=h, json={
        "customer_phone": "0901234567", "shipping_address": "12 Trần Hưng Đạo, Long Xuyên, An Giang"})
    assert r.status_code == 200, r.text
    assert (await _act(client, h, order, "confirm")).status_code == 200
    url = f"/api/v1/admin/orders/{order['id']}/create-shipment"

    admin = await auth_headers(client, *ADMIN)
    with patch("app.modules.shipping.service.get_shipping_provider") as carrier:
        r = await client.post(url, headers=admin, json={"provider": "ghtk"})
    assert r.status_code == 422 and "phiếu xuất kho" in r.json()["detail"], r.text
    carrier.assert_not_called()

    assert (await client.post(_note_url(order), headers=admin)).status_code == 200
    r = await client.post(url, headers=admin, json={"provider": "ghtk"})
    assert r.status_code == 201, r.text
