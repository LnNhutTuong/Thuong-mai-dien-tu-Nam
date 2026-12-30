"""Không cho tạo đơn ERP khi tồn khả dụng còn hạn không đủ (FR-ERP-01)."""
from datetime import date, timedelta

from sqlalchemy import update

from app.modules.inventory.models import InventoryLot
from tests.conftest import ADMIN, auth_headers


async def _setup(client):
    h = await auth_headers(client, *ADMIN)
    wh = (await client.post("/api/v1/warehouses", headers=h,
                            json={"code": "TP-CHK", "name": "Kho TP", "kind": "finished_goods_cold"})).json()
    cat = (await client.post("/api/v1/product-categories", headers=h,
                             json={"code": "CHK", "name": "Kiem tra ton"})).json()
    product = (await client.post("/api/v1/products", headers=h, json={
        "sku": "CAO-CHK", "name": "Cao kiem tra", "category_id": cat["id"],
        "unit": "chai", "product_type": "finished_good"})).json()
    return h, wh, product


async def _order(client, h, *lines):
    return await client.post("/api/v1/orders", headers=h, json={
        "customer_name": "Khach", "order_type": "b2c",
        "items": [{"product_id": pid, "quantity": str(q), "unit_price": "1000"} for pid, q in lines]})


async def _receive(client, h, wh, product, quantity, expiry):
    r = await client.post("/api/v1/inventory/lots/receive", headers=h, json={
        "product_id": product["id"], "warehouse_id": wh["id"], "quantity": str(quantity),
        "expiry_date": expiry.isoformat()})
    assert r.status_code == 201, r.text


async def test_order_is_rejected_without_enough_stock(client):
    h, wh, p = await _setup(client)

    r = await _order(client, h, (p["id"], 1))
    assert r.status_code == 422 and "cần 1 chai, hiện có 0 chai" in r.json()["detail"]
    assert (await client.get("/api/v1/admin/orders", headers=h)).json() == []

    await _receive(client, h, wh, p, 10, date.today() + timedelta(days=90))
    assert (await _order(client, h, (p["id"], 11))).status_code == 422
    # Tách một SKU ra hai dòng không né được kiểm tra
    assert (await _order(client, h, (p["id"], 6), (p["id"], 6))).status_code == 422
    assert (await _order(client, h, (p["id"], 10))).status_code == 201


async def test_stock_expiring_today_does_not_count(client, session_factory):
    h, wh, p = await _setup(client)
    await _receive(client, h, wh, p, 5, date.today() + timedelta(days=1))
    # Phiếu nhập không nhận hàng hết hạn hôm nay, nên đổi HSD thẳng trong DB
    async with session_factory() as db:
        await db.execute(update(InventoryLot).values(expiry_date=date.today()))
        await db.commit()
    assert (await _order(client, h, (p["id"], 1))).status_code == 422
