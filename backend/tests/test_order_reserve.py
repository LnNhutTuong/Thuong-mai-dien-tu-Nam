"""Đơn ERP giữ hàng ngay khi tạo; hủy hoặc xóa đơn thì trả lại."""
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import select, update

from app.modules.inventory.models import InventoryLot, StockMovement
from tests.test_order_stock_check import _order, _receive, _setup


async def _lot(session_factory):
    async with session_factory() as db:
        lot = await db.scalar(select(InventoryLot))
        return Decimal(lot.quantity_on_hand), Decimal(lot.reserved_quantity)


async def _ready(client, quantity=10):
    h, wh, p = await _setup(client)
    await _receive(client, h, wh, p, quantity, date.today() + timedelta(days=90))
    return h, p


async def test_new_order_holds_stock_and_confirm_does_not_hold_twice(client, session_factory):
    h, p = await _ready(client)
    r = await _order(client, h, (p["id"], 7))
    assert r.status_code == 201, r.text
    allocs = r.json()["items"][0]["allocations"]
    assert [a["status"] for a in allocs] == ["reserved"]
    assert await _lot(session_factory) == (10, 7)

    assert (await _order(client, h, (p["id"], 4))).status_code == 422
    products = (await client.get("/api/v1/orders/products", headers=h)).json()
    assert Decimal(str(products[0]["available_quantity"])) == 3

    r = await client.post(f"/api/v1/orders/{r.json()['id']}/confirm", headers=h, json={})
    assert r.status_code == 200, r.text
    assert await _lot(session_factory) == (10, 7)


async def test_cancel_and_delete_return_the_stock(client, session_factory):
    h, p = await _ready(client)
    first = (await _order(client, h, (p["id"], 6))).json()
    second = (await _order(client, h, (p["id"], 4))).json()
    assert await _lot(session_factory) == (10, 10)

    r = await client.post(f"/api/v1/orders/{first['id']}/cancel", headers=h, json={})
    assert r.status_code == 200, r.text
    r = await client.delete(f"/api/v1/orders/{second['id']}", headers=h)
    assert r.status_code == 204, r.text
    assert await _lot(session_factory) == (10, 0)

    async with session_factory() as db:
        moves = (await db.scalars(select(StockMovement))).all()
    held = sum(m.quantity for m in moves if m.movement_type == "RESERVE")
    released = sum(m.quantity for m in moves if m.movement_type == "RELEASE")
    assert held == released == 10


async def test_confirm_rejects_reserved_lot_that_expired_while_waiting(client, session_factory):
    h, p = await _ready(client)
    order = (await _order(client, h, (p["id"], 2))).json()
    async with session_factory() as db:
        await db.execute(update(InventoryLot).values(expiry_date=date.today()))
        await db.commit()
    r = await client.post(f"/api/v1/orders/{order['id']}/confirm", headers=h, json={})
    assert r.status_code == 422 and "đã hết hạn" in r.json()["detail"]
    r = await client.post(f"/api/v1/orders/{order['id']}/cancel", headers=h, json={})
    assert r.status_code == 200, r.text
