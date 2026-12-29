"""FR-ERP-10: quét mã hộp/thùng để xác nhận xuất đúng lô."""
from datetime import date, timedelta
from unittest.mock import patch

import pytest
from sqlalchemy import select

from app.core.config import Settings, settings
from app.modules.audit.models import AuditLog
from app.modules.orders.ship_scan import parse_code
from tests.conftest import ADMIN, KTV, THUKHO, auth_headers
from tests.test_lot_cartons import _receive as _receive_batch_lot
from tests.test_lot_cartons import _setup as _batch_setup
from tests.test_order_reserve import _order
from tests.test_order_stock_check import _setup

SSCC = "089300000000000017"


@pytest.mark.parametrize(
    "raw, expected",
    [
        (f"  {SSCC}\n", ("sscc", SSCC)),
        (f"00{SSCC}", ("sscc", SSCC)),
        (f"(00){SSCC}", ("sscc", SSCC)),
        (f"]C100{SSCC}", ("sscc", SSCC)),
        (f"https://id.gs1.org/00/{SSCC}", ("sscc", SSCC)),
        ("https://trace.mekonggreenai.vn/VC-2026%2F01", ("code", "VC-2026/01")),
        ("https://trace.mekonggreenai.vn/01/08931234567890/10/LO-7/21/SN0001", ("code", "LO-7")),
        ("LOT-20261229-001", ("code", "LOT-20261229-001")),
        ("12345", ("code", "12345")),
    ],
)
def test_parse_code(raw, expected):
    assert parse_code(raw) == expected


def test_scan_is_required_unless_turned_off(monkeypatch):
    monkeypatch.delenv("REQUIRE_SHIP_SCAN", raising=False)
    assert Settings(_env_file=None).require_ship_scan is True
    assert Settings(require_ship_scan="").require_ship_scan is True
    assert Settings(require_ship_scan="false").require_ship_scan is False


async def _act(client, h, order, action, body=None):
    return await client.post(f"/api/v1/orders/{order['id']}/{action}", headers=h, json=body or {})


def _scan_url(order):
    return f"/api/v1/admin/orders/{order['id']}/scan"


async def _scan(client, h, order, code):
    return await client.post(_scan_url(order), headers=h, json={"code": code})


async def _lot_code(client, h, wh, product, days):
    r = await client.post("/api/v1/inventory/lots/receive", headers=h, json={
        "product_id": product["id"], "warehouse_id": wh["id"], "quantity": "5",
        "expiry_date": (date.today() + timedelta(days=days)).isoformat()})
    assert r.status_code == 201, r.text
    return r.json()["lot_code"]


async def _two_lots(client, quantity=8):
    """Ba lô 5 cùng SKU; đơn 8 lấy lô hạn gần nhất và một phần lô kế, lô hạn xa nhất không được chọn."""
    h, wh, p = await _setup(client)
    codes = [await _lot_code(client, h, wh, p, days) for days in (30, 60, 90)]
    order = await _order(client, h, (p["id"], quantity))
    assert order.status_code == 201, order.text
    return h, p, order.json(), codes


async def test_wrong_lot_is_blocked_and_shipping_waits_for_all_lots(client, session_factory, monkeypatch):
    monkeypatch.setattr(settings, "require_ship_scan", True)
    h, _, order, codes = await _two_lots(client)

    r = await _scan(client, h, order, codes[0])
    assert r.status_code == 422 and "Đã xác nhận" in r.json()["detail"]  # đơn còn mới tạo
    assert (await _act(client, h, order, "confirm")).status_code == 200

    status = (await client.get(_scan_url(order), headers=h)).json()
    assert status["required"] and not status["complete"]
    assert [(x["lot_code"], float(x["quantity"])) for x in status["lots"]] == [(codes[0], 5), (codes[1], 3)]

    r = await _scan(client, h, order, codes[2])
    assert r.status_code == 422, r.text
    assert "Sai lô" in r.json()["detail"] and codes[2] in r.json()["detail"]
    r = await _scan(client, h, order, "khong-co-ma-nay")
    assert r.status_code == 422 and "Không tìm thấy" in r.json()["detail"]
    r = await _scan(client, h, order, SSCC)
    assert r.status_code == 422 and "mã thùng" in r.json()["detail"]

    r = await _act(client, h, order, "ship")
    assert r.status_code == 422 and "Chưa quét mã" in r.json()["detail"]

    r = await _scan(client, h, order, f" {codes[0].lower()} ")
    assert r.status_code == 200, r.text
    assert not r.json()["complete"]
    r = await _act(client, h, order, "ship")
    assert r.status_code == 422 and codes[1] in r.json()["detail"] and codes[0] not in r.json()["detail"]

    r = await _scan(client, h, order, codes[1])
    assert r.json()["complete"] and all(x["scanned_at"] for x in r.json()["lots"])
    r = await _act(client, h, order, "ship")
    assert r.status_code == 200, r.text
    assert (await _scan(client, h, order, codes[0])).status_code == 422  # đã xuất thì thôi quét

    async with session_factory() as db:
        logs = (await db.scalars(select(AuditLog).where(AuditLog.action == "scan_ship_code"))).all()
    assert len(logs) == 2


async def test_scan_can_be_turned_off(client, monkeypatch):
    monkeypatch.setattr(settings, "require_ship_scan", False)
    h, _, order, _ = await _two_lots(client)
    assert (await _act(client, h, order, "confirm")).status_code == 200
    assert not (await client.get(_scan_url(order), headers=h)).json()["required"]
    assert (await _act(client, h, order, "ship")).status_code == 200


async def test_warehouse_keeper_scans_but_cannot_ship(client):
    h, _, order, codes = await _two_lots(client)
    assert (await _act(client, h, order, "confirm")).status_code == 200

    ktv = await auth_headers(client, KTV)
    assert (await _scan(client, ktv, order, codes[0])).status_code == 403
    keeper = await auth_headers(client, THUKHO)
    assert (await client.get(_scan_url(order), headers=keeper)).status_code == 200
    assert (await _scan(client, keeper, order, codes[0])).status_code == 200
    assert (await _act(client, keeper, order, "ship")).status_code == 403


async def test_merge_asks_to_scan_again(client):
    h, p, first, codes = await _two_lots(client, quantity=3)
    second = (await _order(client, h, (p["id"], 1))).json()
    assert (await _act(client, h, first, "confirm")).status_code == 200
    assert (await _scan(client, h, first, codes[0])).json()["complete"]

    r = await client.post("/api/v1/orders/merge", headers=h, json={"order_ids": [first["id"], second["id"]]})
    assert r.status_code == 200, r.text
    status = (await client.get(_scan_url(r.json()), headers=h)).json()
    assert not status["complete"] and [x["scanned_at"] for x in status["lots"]] == [None]


async def test_carton_and_trace_link_of_production_lot(client, monkeypatch):
    monkeypatch.setattr(settings, "require_ship_scan", True)
    monkeypatch.setattr(settings, "sscc_company_prefix", "")
    monkeypatch.setattr(settings, "trace_sync_url", "")
    h, ids, wid, batch = await _batch_setup(client)
    lot = await _receive_batch_lot(client, h, ids["TP-HOP"], wid, "10", batch)
    r = await client.post(f"/api/v1/inventory/lots/{lot['id']}/cartons", headers=h,
                          json={"units_per_carton": "5"})
    assert r.status_code == 200, r.text
    sscc = r.json()["cartons"][1]["sscc"]

    for code in (f"00{sscc}", f"https://trace.mekonggreenai.vn/{batch['batch_code']}"):
        order = (await _order(client, h, (ids["TP-HOP"], 2))).json()
        assert (await _act(client, h, order, "confirm")).status_code == 200
        r = await _scan(client, h, order, code)
        assert r.status_code == 200, r.text
        assert r.json()["complete"] and r.json()["lots"][0]["scanned_code"] == code
        assert (await _act(client, h, order, "ship")).status_code == 200


async def test_carrier_shipment_also_waits_for_the_scan(client, monkeypatch):
    monkeypatch.setattr(settings, "require_ship_scan", True)
    monkeypatch.setattr(settings, "ghtk_api_token", "")  # vận đơn giả lập, không gọi ra ngoài
    h, _, order, codes = await _two_lots(client)
    r = await client.patch(f"/api/v1/orders/{order['id']}/recipient", headers=h, json={
        "customer_phone": "0901234567", "shipping_address": "12 Trần Hưng Đạo, Long Xuyên, An Giang"})
    assert r.status_code == 200, r.text
    assert (await _act(client, h, order, "confirm")).status_code == 200
    url = f"/api/v1/admin/orders/{order['id']}/create-shipment"
    body = {"provider": "ghtk"}

    client.cookies.clear()
    assert (await client.post(url, json=body)).status_code == 401  # không lộ mã lô cho người lạ
    ktv = await auth_headers(client, KTV)
    assert (await client.post(url, headers=ktv, json=body)).status_code == 403

    admin = await auth_headers(client, *ADMIN)
    with patch("app.modules.shipping.service.get_shipping_provider") as carrier:
        r = await client.post(url, headers=admin, json=body)
    assert r.status_code == 422 and "Chưa quét mã" in r.json()["detail"], r.text
    carrier.assert_not_called()

    assert (await _scan(client, admin, order, codes[0])).status_code == 200
    assert (await client.post(url, headers=admin, json=body)).status_code == 422  # còn thiếu một lô
    assert (await _scan(client, admin, order, codes[1])).status_code == 200
    r = await client.post(url, headers=admin, json=body)
    assert r.status_code == 201, r.text
