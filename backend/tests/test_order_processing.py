"""FR-ERP-01: gộp đơn, phiếu nhặt hàng theo lô, hoàn hàng."""

from decimal import Decimal

from sqlalchemy import select

from app.core.config import settings
from app.modules.audit.models import AuditLog
from app.modules.inventory.models import InventoryLot, StockMovement
from tests.conftest import KTV
from tests.conftest import auth_headers
from tests.test_order_reserve import _order, _ready

D = Decimal


async def _stock(session_factory):
    async with session_factory() as db:
        lots = (await db.scalars(select(InventoryLot))).all()
        return (
            sum((lot.quantity_on_hand for lot in lots), D("0")),
            sum((lot.reserved_quantity for lot in lots), D("0")),
        )


async def _new(client, h, product, qty):
    r = await _order(client, h, (product["id"], qty))
    assert r.status_code == 201, r.text
    return r.json()


async def _act(client, h, order, action, body=None):
    return await client.post(f"/api/v1/orders/{order['id']}/{action}", headers=h, json=body or {})


async def test_merge_moves_lines_and_keeps_stock(client, session_factory):
    h, p = await _ready(client)
    a = await _new(client, h, p, 2)
    b = await _new(client, h, p, 3)
    assert (await _act(client, h, a, "confirm")).status_code == 200
    stock = await _stock(session_factory)

    r = await client.post("/api/v1/orders/merge", headers=h, json={"order_ids": [b["id"], a["id"]]})
    assert r.status_code == 200, r.text
    merged = r.json()
    assert merged["id"] == a["id"]  # giữ đơn cũ nhất
    assert merged["status"] == "pending"  # một đơn chưa xác nhận thì phải xác nhận lại
    assert [D(i["quantity"]) for i in merged["items"]] == [D("2"), D("3")]
    assert D(merged["total_amount"]) == D(a["total_amount"]) + D(b["total_amount"])
    assert sum(D(x["quantity"]) for i in merged["items"] for x in i["allocations"]) == D("5")
    assert await _stock(session_factory) == stock

    old = (await client.get(f"/api/v1/orders/{b['id']}", headers=h)).json()
    assert old["status"] == "cancelled" and old["items"] == [] and not old["is_returned"]
    assert merged["order_code"] in old["note"]

    # Đơn gộp vẫn xác nhận và xuất kho được đúng 5
    assert (await _act(client, h, merged, "confirm")).status_code == 200
    on_hand = stock[0]
    assert (await _act(client, h, merged, "ship")).status_code == 200
    assert await _stock(session_factory) == (on_hand - 5, D("0"))
    async with session_factory() as db:
        assert await db.scalar(select(AuditLog.id).where(AuditLog.action == "merge_orders"))


async def test_merge_rejects_different_recipient_and_shipped(client, session_factory):
    h, p = await _ready(client)
    a = await _new(client, h, p, 1)
    other = await client.post(
        "/api/v1/orders",
        headers=h,
        json={"order_type": "b2c", "customer_name": "Người khác", "items": [
            {"product_id": p["id"], "quantity": 1, "unit_price": "1000"}
        ]},
    )
    assert other.status_code == 201, other.text
    r = await client.post("/api/v1/orders/merge", headers=h, json={"order_ids": [a["id"], other.json()["id"]]})
    assert r.status_code == 422 and "cùng" in r.json()["detail"]

    b = await _new(client, h, p, 1)
    assert (await _act(client, h, b, "confirm")).status_code == 200
    assert (await _act(client, h, b, "ship")).status_code == 200
    r = await client.post("/api/v1/orders/merge", headers=h, json={"order_ids": [a["id"], b["id"]]})
    assert r.status_code == 422
    r = await client.post("/api/v1/orders/merge", headers=h, json={"order_ids": [a["id"], a["id"]]})
    assert r.status_code == 422


async def test_pick_list_groups_by_lot(client):
    h, p = await _ready(client)
    a = await _new(client, h, p, 2)
    b = await _new(client, h, p, 3)
    url = f"/api/v1/orders/pick-list?ids={a['id']}&ids={b['id']}"
    r = await client.get(url, headers=h)
    assert r.status_code == 422 and a["order_code"] in r.json()["detail"]  # chưa xác nhận

    for order in (a, b):
        assert (await _act(client, h, order, "confirm")).status_code == 200
    r = await client.get(url, headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert [o["order_code"] for o in body["orders"]] == [a["order_code"], b["order_code"]]
    assert sum(D(line["quantity"]) for line in body["lines"]) == D("5")
    assert len({line["lot_id"] for line in body["lines"]}) == len(body["lines"])
    for line in body["lines"]:
        assert line["lot_code"] and line["warehouse_name"]
        assert sum(D(s["quantity"]) for s in line["orders"]) == D(line["quantity"])


async def test_return_restocks_same_lots_once(client, session_factory):
    h, p = await _ready(client)
    on_hand, _ = await _stock(session_factory)
    order = await _new(client, h, p, 4)
    r = await _act(client, h, order, "return", {"reason": "Khách từ chối"})
    assert r.status_code == 422  # chưa xuất kho
    for action in ("confirm", "ship", "complete"):
        assert (await _act(client, h, order, action)).status_code == 200

    r = await _act(client, h, order, "return", {"reason": "   "})
    assert r.status_code == 422
    r = await _act(client, h, order, "return", {"reason": "Khách trả lại"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "cancelled" and body["is_returned"]
    assert body["status_label"] == "Đã hoàn hàng"
    assert body["payment_status"] == "paid"  # chưa bấm hoàn tiền thì không ghi là đã hoàn
    assert await _stock(session_factory) == (on_hand, D("0"))
    assert (await _act(client, h, order, "return", {"reason": "lần 2"})).status_code == 422

    r = await client.post(f"/api/v1/orders/{order['id']}/refund", headers=h)
    assert r.status_code == 200 and r.json()["payment_status"] == "refunded"
    assert (await client.post(f"/api/v1/orders/{order['id']}/refund", headers=h)).status_code == 422
    async with session_factory() as db:
        moves = (await db.scalars(select(StockMovement).where(StockMovement.reference_type == "order_return"))).all()
        assert sum((m.quantity for m in moves), D("0")) == D("4")


async def test_return_damaged_goods_does_not_restock(client, session_factory):
    h, p = await _ready(client)
    on_hand, _ = await _stock(session_factory)
    order = await _new(client, h, p, 3)
    for action in ("confirm", "ship"):
        assert (await _act(client, h, order, action)).status_code == 200
    r = await _act(client, h, order, "return", {"reason": "Vỡ hộp", "restock": False, "refunded": True})
    assert r.status_code == 422  # COD chưa thu tiền
    r = await _act(client, h, order, "return", {"reason": "Vỡ hộp", "restock": False})
    assert r.status_code == 200, r.text
    statuses = {a["status"] for i in r.json()["items"] for a in i["allocations"]}
    assert statuses == {"discarded"}
    assert await _stock(session_factory) == (on_hand - 3, D("0"))


async def test_permissions(client):
    h, p = await _ready(client)
    order = await _new(client, h, p, 1)
    ktv = await auth_headers(client, KTV)
    r = await client.get(f"/api/v1/orders/pick-list?ids={order['id']}", headers=ktv)
    assert r.status_code == 403
    r = await client.post("/api/v1/orders/merge", headers=ktv, json={"order_ids": [1, 2]})
    assert r.status_code == 403
    r = await _act(client, ktv, order, "return", {"reason": "x"})
    assert r.status_code == 403


async def test_sender_comes_from_settings(client, monkeypatch):
    h, _ = await _ready(client)
    monkeypatch.setattr(settings, "shipping_origin_name", "Trại nấm A")
    monkeypatch.setattr(settings, "shipping_origin_phone", "0912345678")

    r = await client.get("/api/v1/orders/sender", headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["name"] == "Trại nấm A"
    assert r.json()["phone"] == "0912345678"
    assert (await client.get("/api/v1/orders/sender")).status_code == 401


async def test_add_missing_recipient_then_ship_by_carrier(client, session_factory):
    h, p = await _ready(client)
    created = await client.post(
        "/api/v1/orders",
        headers=h,
        json={"order_type": "b2c", "customer_name": "Khách thiếu địa chỉ", "items": [
            {"product_id": p["id"], "quantity": 1, "unit_price": "1000"}
        ]},
    )
    assert created.status_code == 201, created.text
    order = created.json()
    assert (await _act(client, h, order, "confirm")).status_code == 200
    shipment = f"/api/v1/admin/orders/{order['id']}/create-shipment"
    assert (await client.post(shipment, headers=h, json={"provider": "ghtk"})).status_code == 422

    url = f"/api/v1/orders/{order['id']}/recipient"
    assert (await client.patch(url, headers=h, json={})).status_code == 422
    assert (await client.patch(url, headers=h, json={"customer_phone": "123"})).status_code == 422

    r = await client.patch(url, headers=h, json={"customer_phone": "+84 912 345 678"})
    assert r.status_code == 200, r.text
    r = await client.patch(url, headers=h, json={"shipping_address": "  1 Trần Hưng Đạo, An Giang "})
    assert r.status_code == 200, r.text
    assert r.json()["customer_phone"] == "0912345678"  # để trống thì giữ nguyên
    assert r.json()["shipping_address"] == "1 Trần Hưng Đạo, An Giang"
    assert r.json()["status"] == "confirmed"

    assert (await client.post(shipment, headers=h, json={"provider": "ghtk"})).status_code in (200, 201)
    assert (await client.patch(url, headers=h, json={"shipping_address": "Địa chỉ khác"})).status_code == 422
    async with session_factory() as db:
        assert await db.scalar(select(AuditLog.id).where(AuditLog.action == "update_order_recipient"))


async def test_recipient_needs_update_permission(client):
    h, p = await _ready(client)
    order = await _new(client, h, p, 1)
    ktv = await auth_headers(client, KTV)
    r = await client.patch(
        f"/api/v1/orders/{order['id']}/recipient", headers=ktv, json={"shipping_address": "12345 abc"}
    )
    assert r.status_code == 403
