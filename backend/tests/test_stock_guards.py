"""Chặn các thao tác làm sai tồn kho, và danh sách đơn/lô không tăng số truy vấn theo số dòng.

Các lỗi do hai yêu cầu cùng lúc (khóa dòng) chỉ tái hiện được trên PostgreSQL, không test ở đây.
"""
from sqlalchemy import event

from tests.conftest import ADMIN, QUANLY, SALES, THUKHO, auth_headers, harvest_and_dry

EXP = "2027-12-01"


async def _base(client):
    admin = await auth_headers(client, *ADMIN)
    cat = (await client.post("/api/v1/product-categories", headers=admin,
                             json={"code": "SG", "name": "Test"})).json()

    async def product(sku, kind):
        r = await client.post("/api/v1/products", headers=admin, json={
            "sku": sku, "name": sku, "category_id": cat["id"], "unit": "kg", "product_type": kind})
        assert r.status_code == 201, r.text
        return r.json()["id"]

    wh = (await client.post("/api/v1/warehouses", headers=admin,
                            json={"code": "SG-K", "name": "Kho", "kind": "raw_material"})).json()
    return product, wh["id"]


async def _receive(client, h, pid, wid, qty, **extra):
    r = await client.post("/api/v1/inventory/lots/receive", headers=h, json={
        "product_id": pid, "warehouse_id": wid, "quantity": str(qty), "expiry_date": EXP, **extra})
    assert r.status_code == 201, r.text
    return r.json()


async def _order(client, h, pid, qty):
    r = await client.post("/api/v1/orders", headers=h, json={
        "customer_name": "A", "items": [{"product_id": pid, "quantity": str(qty), "unit_price": "1"}]})
    assert r.status_code == 201, r.text
    return r.json()


async def _batch(client, h, raw_id, name="CT"):
    f = (await client.post("/api/v1/batches/formulas", headers=h, json={
        "name": name, "base_bag_count": 1, "items": [{"product_id": raw_id, "quantity": "1"}]})).json()
    r = await client.post("/api/v1/batches", headers=h, json={"formula_id": f["id"], "strain_source": "VCD-F1", "bag_count": 1})
    assert r.status_code == 201, r.text
    return r.json()


async def test_manual_release_or_consume_cannot_take_stock_held_for_order(client):
    product, wid = await _base(client)
    kho = await auth_headers(client, THUKHO)
    sales = await auth_headers(client, SALES)
    pid = await product("TP", "finished_good")
    lot = await _receive(client, kho, pid, wid, 100)
    o = await _order(client, sales, pid, 10)
    assert (await client.post(f"/api/v1/orders/{o['id']}/confirm", headers=sales, json={})).status_code == 200

    url = f"/api/v1/inventory/lots/{lot['id']}"
    for action in ("release-reservation", "consume-reserved"):
        r = await client.post(f"{url}/{action}", headers=kho, json={"quantity": "1"})
        assert r.status_code == 422 and "đơn hàng" in r.json()["detail"], r.text

    # Phần giữ chỗ thủ công vẫn hủy được, đúng bằng số đã giữ
    r = await client.post("/api/v1/inventory/reserve-fefo", headers=kho,
                          json={"product_id": pid, "quantity": "5"})
    assert r.status_code == 200, r.text
    assert (await client.post(f"{url}/release-reservation", headers=kho,
                              json={"quantity": "6"})).status_code == 422
    r = await client.post(f"{url}/release-reservation", headers=kho, json={"quantity": "5"})
    assert r.status_code == 200 and float(r.json()["reserved_quantity"]) == 10
    assert (await client.post(f"/api/v1/orders/{o['id']}/ship", headers=sales, json={})).status_code == 200


async def test_cannot_delete_batch_with_issued_materials_or_finished_goods(client):
    product, wid = await _base(client)
    kho = await auth_headers(client, THUKHO)
    mgr = await auth_headers(client, QUANLY)
    raw = await product("NL", "substrate_material")
    fg = await product("TP", "finished_good")
    await _receive(client, kho, raw, wid, 100)

    issued = await _batch(client, mgr, raw, "A")
    assert (await client.post(f"/api/v1/inventory/issue-batch/{issued['id']}", headers=kho,
                              json={})).status_code == 200
    r = await client.delete(f"/api/v1/batches/{issued['id']}", headers=mgr)
    assert r.status_code == 409 and "xuất kho" in r.json()["detail"]

    done = await _batch(client, mgr, raw, "B")
    for stage in ("hap_121", "uom_soi", "ra_qua_the", "thu_hoach", "say_lanh_dong_goi"):
        if stage == "say_lanh_dong_goi":
            await harvest_and_dry(client, mgr, done["id"])
        await client.post(f"/api/v1/batches/{done['id']}/advance", headers=mgr, json={"to_status": stage})
    await _receive(client, kho, fg, wid, 1, production_batch_id=done["id"])
    r = await client.delete(f"/api/v1/batches/{done['id']}", headers=mgr)
    assert r.status_code == 409 and "thành phẩm" in r.json()["detail"]

    # Lô chưa phát sinh gì thì vẫn xóa được
    empty = await _batch(client, mgr, raw, "C")
    assert (await client.delete(f"/api/v1/batches/{empty['id']}", headers=mgr)).status_code == 204


async def test_order_and_batch_lists_use_constant_number_of_queries(client, session_factory):
    product, wid = await _base(client)
    kho = await auth_headers(client, THUKHO)
    mgr = await auth_headers(client, QUANLY)
    sales = await auth_headers(client, SALES)
    raw = await product("NL", "substrate_material")
    fg = await product("TP", "finished_good")
    await _receive(client, kho, raw, wid, 100)
    await _receive(client, kho, fg, wid, 100)

    engine = session_factory.kw["bind"].sync_engine
    count = [0]

    def on_query(*_):
        count[0] += 1

    async def queries(url, headers):
        count[0] = 0
        event.listen(engine, "before_cursor_execute", on_query)
        try:
            r = await client.get(url, headers=headers)
        finally:
            event.remove(engine, "before_cursor_execute", on_query)
        assert r.status_code == 200
        return count[0], r.json()

    async def add():
        o = await _order(client, sales, fg, 1)
        await client.post(f"/api/v1/orders/{o['id']}/confirm", headers=sales, json={})
        await _batch(client, mgr, raw, f"Q{o['id']}")

    await add()
    one = {u: (await queries(u, h))[0] for u, h in
           (("/api/v1/orders", sales), ("/api/v1/batches", mgr), ("/api/v1/batches/formulas", mgr))}
    for _ in range(4):
        await add()
    for url, headers in (("/api/v1/orders", sales), ("/api/v1/batches", mgr),
                         ("/api/v1/batches/formulas", mgr)):
        n, body = await queries(url, headers)
        assert len(body) == 5 and n == one[url], (url, one[url], n)

    orders = (await queries("/api/v1/orders", sales))[1]
    assert orders[0]["items"][0]["allocations"][0]["status"] == "reserved"
    page = (await queries("/api/v1/orders?limit=2&offset=2", sales))[1]
    assert [o["id"] for o in page] == [o["id"] for o in orders[2:4]]
