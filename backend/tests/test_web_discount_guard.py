"""Đơn đặt từ web bị chèn số giảm giá không được xác nhận, nhặt hàng hay xuất kho."""
from decimal import Decimal

from sqlalchemy import select, update

from app.modules.inventory.models import InventoryLot
from app.modules.orders.models import Order
from tests.conftest import ADMIN, auth_headers
from tests.test_payments import _seed_payment_catalog


async def _web_order(client, session: str, variant_id: int, discount: str, method: str = "cod") -> dict:
    hdrs = {"X-Cart-Session": session}
    await client.post("/api/v1/ecom/cart/items", headers=hdrs, json={"variant_id": variant_id, "quantity": 2})
    token = (await client.post("/api/v1/ecom/cart/reserve", headers=hdrs)).json()["reservation_token"]
    r = await client.post("/api/v1/ecom/orders", headers=hdrs, json={
        "channel": "b2c", "customer_name": "Nguyễn Văn A", "customer_phone": "0903111222",
        "shipping_address": "10 Hòa Bình, Cần Thơ", "payment_method": method,
        "discount_amount": discount, "reservation_token": token,
    })
    assert r.status_code == 201, r.text
    return r.json()


async def _lot(session_factory, lot_id: int) -> tuple[Decimal, Decimal]:
    async with session_factory() as db:
        lot = await db.scalar(select(InventoryLot).where(InventoryLot.id == lot_id))
        return lot.quantity_on_hand, lot.reserved_quantity


async def _force_status(session_factory, order_id: int, status: str) -> None:
    async with session_factory() as db:
        await db.execute(update(Order).where(Order.id == order_id).values(status=status))
        await db.commit()


async def test_discounted_web_order_cannot_leave_the_warehouse(client, session_factory):
    ids = await _seed_payment_catalog(session_factory, stock_qty=10)
    h = await auth_headers(client, ADMIN[0], ADMIN[1])
    for n, discount in enumerate(("999999999", "1000")):
        order = await _web_order(client, f"chen-giam-gia-{n}", ids["variant_id"], discount)
        url = f"/api/v1/orders/{order['id']}"

        r = await client.post(f"{url}/confirm", headers=h, json={})
        assert r.status_code == 422 and "giảm giá không hợp lệ" in r.text

        # Đơn đã xác nhận hoặc đã thanh toán từ trước khi có chốt chặn
        for status in ("confirmed", "paid"):
            await _force_status(session_factory, order["id"], status)
            assert (await client.post(f"{url}/ship", headers=h, json={})).status_code == 422
            r = await client.get(f"/api/v1/orders/pick-list?ids={order['id']}", headers=h)
            assert r.status_code == 422 and "giảm giá không hợp lệ" in r.text
        assert await _lot(session_factory, ids["lot_id"]) == (10, 2)

        assert (await client.post(f"{url}/cancel", headers=h, json={})).status_code == 200
        assert await _lot(session_factory, ids["lot_id"]) == (10, 0)


async def test_normal_web_order_still_ships(client, session_factory):
    ids = await _seed_payment_catalog(session_factory, stock_qty=10)
    h = await auth_headers(client, ADMIN[0], ADMIN[1])
    order = await _web_order(client, "khach-that", ids["variant_id"], "0")
    url = f"/api/v1/orders/{order['id']}"
    assert (await client.post(f"{url}/confirm", headers=h, json={})).status_code == 200
    assert (await client.get(f"/api/v1/orders/pick-list?ids={order['id']}", headers=h)).status_code == 200
    assert (await client.post(f"{url}/ship", headers=h, json={})).status_code == 200
    assert await _lot(session_factory, ids["lot_id"]) == (8, 0)
