"""Hàng trong kho lỗi/hủy không được tự động lấy cho đơn hàng, FEFO hay bao bì."""
from datetime import timedelta
from decimal import Decimal

from sqlalchemy import update

from app.core.clock import today_vn
from app.modules.inventory.models import InventoryLot
from app.modules.warehouses.models import Warehouse
from tests.conftest import ADMIN, auth_headers
from tests.test_order_stock_check import _order


async def _create(client, h, path, **body):
    r = await client.post(f"/api/v1/{path}", headers=h, json=body)
    assert r.status_code == 201, r.text
    return r.json()


async def _setup(client):
    h = await auth_headers(client, *ADMIN)
    cat = await _create(client, h, "product-categories", code="LOI", name="Kho loi")
    product = await _create(client, h, "products", sku="CAO-LOI", name="Cao", category_id=cat["id"],
                            unit="chai", product_type="finished_good")
    good = await _create(client, h, "warehouses", code="TP", name="Kho TP", kind="finished_goods_cold")
    bad = await _create(client, h, "warehouses", code="HUY", name="Kho huy", kind="defective")
    return h, cat, product, good, bad


async def _receive(client, h, product, warehouse, quantity, days=365):
    return await _create(client, h, "inventory/lots/receive", product_id=product["id"],
                         warehouse_id=warehouse["id"], quantity=str(quantity),
                         expiry_date=(today_vn() + timedelta(days=days)).isoformat())


async def _fefo(client, h, action, product, quantity, warehouse=None):
    body = {"product_id": product["id"], "quantity": str(quantity)}
    if warehouse:
        body["warehouse_id"] = warehouse["id"]
    return await client.post(f"/api/v1/inventory/{action}-fefo", headers=h, json=body)


async def test_orders_never_take_defective_stock(client):
    h, _, p, good, bad = await _setup(client)
    await _receive(client, h, p, bad, 50, days=10)   # hạn gần nhất: FEFO cũ sẽ lấy lô này trước

    r = await _order(client, h, (p["id"], 1))
    assert r.status_code == 422 and "hiện có 0 chai" in r.json()["detail"]

    lot = await _receive(client, h, p, good, 3)
    options = (await client.get("/api/v1/orders/products", headers=h)).json()
    assert Decimal(str(options[0]["available_quantity"])) == 3
    assert (await _order(client, h, (p["id"], 4))).status_code == 422
    r = await _order(client, h, (p["id"], 3))
    assert r.status_code == 201, r.text
    assert [a["lot_id"] for a in r.json()["items"][0]["allocations"]] == [lot["id"]]


async def test_manual_fefo_takes_defective_stock_only_to_dispose_of_it(client):
    h, _, p, good, bad = await _setup(client)
    await _receive(client, h, p, bad, 5, days=10)
    await _receive(client, h, p, good, 2)

    for action in ("issue", "reserve"):
        assert (await _fefo(client, h, action, p, 3)).status_code == 422, action
    assert (await _fefo(client, h, "reserve", p, 1, bad)).status_code == 422

    r = await _fefo(client, h, "issue", p, 5, bad)   # chọn đích danh kho hủy để xuất hủy
    assert r.status_code == 200, r.text
    r = await _fefo(client, h, "issue", p, 2)
    assert r.status_code == 200 and [a["warehouse_name"] for a in r.json()["allocations"]] == ["Kho TP"], r.text


async def test_packaging_ignores_defective_stock(client):
    h, cat, finished, good, bad = await _setup(client)
    box = await _create(client, h, "products", sku="BB-LOI", name="Hop", category_id=cat["id"],
                        unit="cái", product_type="finished_packaging")
    lot = await _receive(client, h, finished, good, 10)
    await _receive(client, h, box, bad, 100)
    await _create(client, h, "packaging-boms", product_id=finished["id"], base_quantity=1,
                  items=[{"product_id": box["id"], "quantity": "1"}])
    url = f"/api/v1/inventory/lots/{lot['id']}/packaging"
    assert Decimal(str((await client.get(url, headers=h)).json()["items"][0]["available"])) == 0
    assert (await client.post(url, headers=h)).status_code == 422


async def test_confirm_and_ship_reject_a_lot_that_is_now_in_a_defective_warehouse(client, session_factory):
    h, _, p, good, _ = await _setup(client)
    await _receive(client, h, p, good, 10)
    waiting = (await _order(client, h, (p["id"], 2))).json()
    confirmed = (await _order(client, h, (p["id"], 3))).json()
    r = await client.post(f"/api/v1/orders/{confirmed['id']}/confirm", headers=h, json={})
    assert r.status_code == 200, r.text

    async with session_factory() as db:
        await db.execute(update(Warehouse).where(Warehouse.id == good["id"]).values(kind="defective"))
        await db.commit()

    for order, action in ((waiting, "confirm"), (confirmed, "ship")):
        r = await client.post(f"/api/v1/orders/{order['id']}/{action}", headers=h, json={})
        assert r.status_code == 422 and "kho lỗi/hủy" in r.json()["detail"], (action, r.text)
        r = await client.post(f"/api/v1/orders/{order['id']}/cancel", headers=h, json={})
        assert r.status_code == 200, r.text

    async with session_factory() as db:
        lot = (await db.execute(InventoryLot.__table__.select())).one()
    assert (lot.quantity_on_hand, lot.reserved_quantity) == (10, 0)
