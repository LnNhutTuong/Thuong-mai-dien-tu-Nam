"""FR-ERP-12: cảnh báo tồn tối thiểu và thành phẩm còn dưới 60 ngày hạn sử dụng."""
from datetime import timedelta
from decimal import Decimal

from sqlalchemy import update

from app.core.clock import today_vn
from app.modules.inventory.models import InventoryLot
from tests.conftest import ADMIN, SALES, auth_headers


async def _setup(client):
    h = await auth_headers(client, *ADMIN)
    cat = (await client.post("/api/v1/product-categories", headers=h,
                             json={"code": "CB", "name": "Canh bao"})).json()
    return h, cat["id"]


async def _product(client, h, cat, sku, product_type="finished_good", **extra):
    r = await client.post("/api/v1/products", headers=h, json={
        "sku": sku, "name": f"Hang {sku}", "category_id": cat, "unit": "chai",
        "product_type": product_type, **extra})
    assert r.status_code == 201, r.text
    return r.json()


async def _warehouse(client, h, code, kind="finished_goods_cold"):
    r = await client.post("/api/v1/warehouses", headers=h, json={"code": code, "name": code, "kind": kind})
    assert r.status_code == 201, r.text
    return r.json()


async def _receive(client, h, product, warehouse, quantity, days=365):
    r = await client.post("/api/v1/inventory/lots/receive", headers=h, json={
        "product_id": product["id"], "warehouse_id": warehouse["id"], "quantity": str(quantity),
        "expiry_date": (today_vn() + timedelta(days=days)).isoformat()})
    assert r.status_code == 201, r.text
    return r.json()


async def _alerts(client, h):
    r = await client.get("/api/v1/inventory/alerts", headers=h)
    assert r.status_code == 200, r.text
    return r.json()


def _low(alerts):
    return {a["sku"]: Decimal(a["available_quantity"]) for a in alerts["low_stock"]}


async def test_low_stock_follows_available_quantity(client):
    h, cat = await _setup(client)
    wh = await _warehouse(client, h, "TP")
    watched = await _product(client, h, cat, "A", min_stock="10")
    await _product(client, h, cat, "KHONG-THEO-DOI")
    await _product(client, h, cat, "NGUNG", min_stock="5", is_active=False)

    assert _low(await _alerts(client, h)) == {"A": 0}  # chưa có lô nào vẫn phải nhắc

    await _receive(client, h, watched, wh, 10)
    assert _low(await _alerts(client, h)) == {}  # bằng mức tối thiểu thì chưa cảnh báo

    r = await client.post("/api/v1/inventory/reserve-fefo", headers=h,
                          json={"product_id": watched["id"], "quantity": "3"})
    assert r.status_code == 200, r.text
    assert _low(await _alerts(client, h)) == {"A": 7}  # hàng giữ chỗ không còn dùng được


async def test_expired_and_defective_stock_do_not_count(client, session_factory):
    h, cat = await _setup(client)
    good = await _warehouse(client, h, "TP")
    bad = await _warehouse(client, h, "LOI", "defective")
    product = await _product(client, h, cat, "A", min_stock="10")
    expired = await _receive(client, h, product, good, 50)
    await _receive(client, h, product, bad, 50, days=10)
    await _receive(client, h, product, good, 4)
    # Phiếu nhập không nhận hàng đã hết hạn, nên đổi HSD thẳng trong DB
    async with session_factory() as db:
        await db.execute(update(InventoryLot).where(InventoryLot.id == expired["id"])
                         .values(expiry_date=today_vn() - timedelta(days=1)))
        await db.commit()

    alerts = await _alerts(client, h)
    assert _low(alerts) == {"A": 4}
    # lô đã hết hạn vẫn nằm trong danh sách để xử lý, lô ở kho lỗi/hủy thì không
    assert [(a["lot_id"], a["days_left"]) for a in alerts["near_expiry"]] == [(expired["id"], -1)]


async def test_near_expiry_is_finished_goods_under_sixty_days(client):
    h, cat = await _setup(client)
    wh = await _warehouse(client, h, "TP")
    finished = await _product(client, h, cat, "TP-1")
    material = await _product(client, h, cat, "NL-1", "substrate_material")
    near = await _receive(client, h, finished, wh, 2, days=59)
    soonest = await _receive(client, h, finished, wh, 3, days=5)
    await _receive(client, h, finished, wh, 4, days=60)  # đúng 60 ngày: chưa cảnh báo
    await _receive(client, h, material, wh, 5, days=5)   # nguyên liệu không thuộc cảnh báo cận date
    emptied = await _receive(client, h, finished, wh, 1, days=2)
    r = await client.post("/api/v1/inventory/issue-fefo", headers=h,
                          json={"product_id": finished["id"], "quantity": "1"})
    assert r.status_code == 200, r.text  # FEFO lấy đúng lô còn 2 ngày

    alerts = await _alerts(client, h)
    assert alerts["near_expiry_days"] == 60
    assert [(a["lot_id"], a["days_left"]) for a in alerts["near_expiry"]] == [(soonest["id"], 5), (near["id"], 59)]
    assert emptied["id"] not in [a["lot_id"] for a in alerts["near_expiry"]]


async def test_alerts_need_login_and_are_readable_by_viewers(client):
    client.cookies.clear()
    assert (await client.get("/api/v1/inventory/alerts")).status_code == 401
    h = await auth_headers(client, SALES)
    assert await _alerts(client, h) == {"near_expiry_days": 60, "low_stock": [], "near_expiry": []}


async def test_min_stock_is_saved_validated_and_kept(client):
    h, cat = await _setup(client)
    product = await _product(client, h, cat, "A", min_stock="12.5")
    assert Decimal(product["min_stock"]) == Decimal("12.5")
    url = f"/api/v1/products/{product['id']}"
    body = {"sku": "A", "name": "Hang A", "category_id": cat, "unit": "chai", "product_type": "finished_good"}

    assert (await client.put(url, headers=h, json={**body, "min_stock": "-1"})).status_code == 422
    r = await client.put(url, headers=h, json=body)  # không gửi trường này thì giữ nguyên
    assert r.status_code == 200 and Decimal(r.json()["min_stock"]) == Decimal("12.5"), r.text
    r = await client.put(url, headers=h, json={**body, "min_stock": None})
    assert r.status_code == 200 and r.json()["min_stock"] is None, r.text


async def test_product_with_cost_price_can_still_be_edited(client):
    """Giá vốn là số Decimal, từng làm ghi nhật ký lỗi 500 khi sửa hoặc xóa hàng hóa."""
    h, cat = await _setup(client)
    wh = await _warehouse(client, h, "NL", "raw_material")
    product = await _product(client, h, cat, "A", "substrate_material", min_stock="3")
    r = await client.post("/api/v1/inventory/lots/receive", headers=h, json={
        "product_id": product["id"], "warehouse_id": wh["id"], "quantity": "5", "unit_cost": "1000",
        "expiry_date": (today_vn() + timedelta(days=90)).isoformat()})
    assert r.status_code == 201, r.text

    url = f"/api/v1/products/{product['id']}"
    r = await client.put(url, headers=h, json={**product, "name": "Ten moi"})
    assert r.status_code == 200 and r.json()["name"] == "Ten moi", r.text

    spare = await _product(client, h, cat, "B", min_stock="3")  # có số Decimal, chưa có lô
    r = await client.delete(f"/api/v1/products/{spare['id']}", headers=h)
    assert r.status_code == 204, r.text
