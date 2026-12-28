"""FR-ERP-08: số chứng từ, đơn giá nhập và giá vốn bình quân gia quyền."""
from datetime import date, timedelta

from sqlalchemy import select

from app.modules.products.models import Product
from tests.conftest import ADMIN, KETOAN, KTV, QUANLY, SALES, THUKHO, auth_headers

EXPIRY = (date.today() + timedelta(days=365)).isoformat()


async def _setup(client):
    h = await auth_headers(client, *ADMIN)
    category = (await client.post("/api/v1/product-categories", headers=h,
                                  json={"code": "NL", "name": "Nguyen lieu"})).json()
    product = (await client.post("/api/v1/products", headers=h, json={
        "sku": "NL-1", "name": "Loi ngo", "category_id": category["id"],
        "unit": "kg", "product_type": "substrate_material"})).json()
    warehouse = (await client.post("/api/v1/warehouses", headers=h,
                                   json={"code": "K1", "name": "Kho NL", "kind": "raw_material"})).json()
    return h, product["id"], warehouse["id"]


async def _receive(client, h, pid, wid, quantity, **extra):
    r = await client.post("/api/v1/inventory/lots/receive", headers=h, json={
        "product_id": pid, "warehouse_id": wid, "quantity": quantity, "expiry_date": EXPIRY, **extra})
    assert r.status_code == 201, r.text
    return r.json()


async def _average(session_factory, pid):
    async with session_factory() as db:
        value = await db.scalar(select(Product.average_cost).where(Product.id == pid))
    return None if value is None else float(value)


async def _issue(client, h, pid, quantity):
    r = await client.post("/api/v1/inventory/issue-fefo", headers=h, json={"product_id": pid, "quantity": quantity})
    assert r.status_code == 200, r.text


async def test_weighted_average_follows_receipts_and_issues(client, session_factory):
    h, pid, wid = await _setup(client)
    lot = await _receive(client, h, pid, wid, "100", unit_cost="1000", document_no=" HD-001 ",
                         supplier_name="NCC A")
    assert (lot["document_no"], float(lot["unit_cost"]), float(lot["average_cost"])) == ("HD-001", 1000, 1000)
    await _receive(client, h, pid, wid, "300", unit_cost="2000")
    assert await _average(session_factory, pid) == 1750
    await _issue(client, h, pid, "200")
    assert await _average(session_factory, pid) == 1750  # xuất kho không đổi giá
    await _receive(client, h, pid, wid, "200", unit_cost="750")  # (200*1750 + 200*750) / 400
    assert await _average(session_factory, pid) == 1250
    await _receive(client, h, pid, wid, "100")  # không có đơn giá thì không đổi
    assert await _average(session_factory, pid) == 1250
    await _issue(client, h, pid, "500")
    await _receive(client, h, pid, wid, "10", unit_cost="3000")  # hết hàng rồi nhập lại
    assert await _average(session_factory, pid) == 3000


async def test_editing_and_deleting_a_receipt_recomputes(client, session_factory):
    h, pid, wid = await _setup(client)
    await _receive(client, h, pid, wid, "100", unit_cost="1000")
    wrong = await _receive(client, h, pid, wid, "100", unit_cost="90000")
    url = f"/api/v1/inventory/lots/{wrong['id']}"
    keep = {"warehouse_id": wid, "expiry_date": EXPIRY}

    r = await client.put(url, headers=h, json={**keep, "unit_cost": "3000", "document_no": "HD-9"})
    assert r.status_code == 200, r.text
    assert await _average(session_factory, pid) == 2000
    r = await client.put(url, headers=h, json={**keep, "note": "khong gui gia"})
    assert (float(r.json()["unit_cost"]), r.json()["document_no"]) == (3000, "HD-9")
    await client.put(url, headers=h, json={**keep, "quantity": "300"})
    assert await _average(session_factory, pid) == 2500
    assert (await client.delete(url, headers=h)).status_code == 204
    assert await _average(session_factory, pid) == 1000


async def test_validation_and_who_can_see_cost(client):
    h, pid, wid = await _setup(client)
    for bad in ("0", "-1", "1.234"):
        r = await client.post("/api/v1/inventory/lots/receive", headers=h, json={
            "product_id": pid, "warehouse_id": wid, "quantity": "1", "expiry_date": EXPIRY, "unit_cost": bad})
        assert r.status_code == 422, bad
    await _receive(client, h, pid, wid, "5", unit_cost="1200", document_no="HD-2")

    for email, sees in ((THUKHO, True), (QUANLY, True), (KETOAN, True), (KTV, False), (SALES, False)):
        headers = await auth_headers(client, email)
        row = (await client.get("/api/v1/inventory/lots", headers=headers)).json()[0]
        assert (row["unit_cost"] is not None, row["average_cost"] is not None) == (sees, sees), email
        assert row["document_no"] == "HD-2"
