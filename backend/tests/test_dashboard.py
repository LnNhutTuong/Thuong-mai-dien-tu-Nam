"""FR-ERP-21: trang Tổng quan (doanh thu, tồn theo lô, thu hoạch, sạch mốc) và xuất Excel."""
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from io import BytesIO

from openpyxl import load_workbook
from sqlalchemy import select, update

from app.core.clock import today_vn
from app.modules.audit.models import AuditLog
from app.modules.inventory.models import InventoryLot
from app.modules.orders.models import Order
from tests.conftest import ADMIN, KETOAN, KTV, SALES, THUKHO, auth_headers

D = Decimal


async def _setup(client):
    h = await auth_headers(client, *ADMIN)
    cat = (await client.post("/api/v1/product-categories", headers=h, json={"code": "DB", "name": "Bang"})).json()
    return h, cat["id"]


async def _product(client, h, cat, sku, name=None, product_type="finished_good"):
    r = await client.post("/api/v1/products", headers=h, json={
        "sku": sku, "name": name or f"Hang {sku}", "category_id": cat, "unit": "chai", "product_type": product_type})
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


async def _order(client, h, product, qty, price, order_type="b2c", ship=True):
    r = await client.post("/api/v1/orders", headers=h, json={
        "customer_name": "Khach", "order_type": order_type, "customer_phone": "0901234567",
        "shipping_address": "1 Tran Hung Dao, An Giang",
        "items": [{"product_id": product["id"], "quantity": str(qty), "unit_price": str(price)}]})
    assert r.status_code == 201, r.text
    order = r.json()
    if ship:
        for action in ("confirm", "ship"):
            r = await client.post(f"/api/v1/orders/{order['id']}/{action}", headers=h, json={})
            assert r.status_code == 200, r.text
    return order


async def _overview(client, h, **params):
    r = await client.get("/api/v1/dashboard", headers=h, params=params)
    assert r.status_code == 200, r.text
    return r.json()


async def test_revenue_counts_only_shipped_orders(client):
    h, cat = await _setup(client)
    wh = await _warehouse(client, h, "TP")
    a = await _product(client, h, cat, "A")
    b = await _product(client, h, cat, "B")
    await _receive(client, h, a, wh, 100)
    await _receive(client, h, b, wh, 100)

    await _order(client, h, a, 2, 1000)
    await _order(client, h, b, 1, 50000, order_type="b2b")
    await _order(client, h, a, 7, 1000, ship=False)          # chưa xuất kho
    cancelled = await _order(client, h, a, 3, 1000, ship=False)
    assert (await client.post(f"/api/v1/orders/{cancelled['id']}/cancel", headers=h, json={})).status_code == 200
    returned = await _order(client, h, b, 4, 9000)
    r = await client.post(f"/api/v1/orders/{returned['id']}/return", headers=h,
                          json={"reason": "Khach tra", "restock": True, "refunded": False})
    assert r.status_code == 200, r.text

    revenue = (await _overview(client, h))["revenue"]
    assert (D(revenue["b2c"]), D(revenue["b2b"]), D(revenue["total"])) == (2000, 50000, 52000)
    assert revenue["order_count"] == 2
    assert len(revenue["series"]) == 30
    assert revenue["series"][-1]["period_start"] == today_vn().isoformat()
    assert D(revenue["series"][-1]["b2b"]) == 50000
    assert [(p["sku"], D(p["quantity"]), D(p["amount"])) for p in revenue["top_products"]] == [
        ("B", 1, 50000), ("A", 2, 2000)]


async def test_parcel_the_carrier_is_returning_is_not_revenue(client, session_factory):
    h, cat = await _setup(client)
    wh = await _warehouse(client, h, "TP")
    a = await _product(client, h, cat, "A")
    await _receive(client, h, a, wh, 100)
    await _order(client, h, a, 1, 1000)
    coming_back = await _order(client, h, a, 1, 7000)
    async with session_factory() as db:
        await db.execute(update(Order).where(Order.id == coming_back["id"]).values(shipping_status="returned"))
        await db.commit()

    revenue = (await _overview(client, h))["revenue"]
    assert (D(revenue["total"]), revenue["order_count"]) == (1000, 1)
    assert D(revenue["top_products"][0]["amount"]) == 1000


async def test_days_follow_vietnam_time_and_previous_period(client, session_factory):
    h, cat = await _setup(client)
    wh = await _warehouse(client, h, "TP")
    a = await _product(client, h, cat, "A")
    await _receive(client, h, a, wh, 100)
    late = await _order(client, h, a, 1, 1000)
    old = await _order(client, h, a, 1, 4000)
    async with session_factory() as db:
        # 17h30 UTC ngày 10 là 0h30 ngày 11 giờ Việt Nam
        await db.execute(update(Order).where(Order.id == late["id"])
                         .values(shipped_at=datetime(2026, 3, 10, 17, 30, tzinfo=UTC)))
        await db.execute(update(Order).where(Order.id == old["id"])
                         .values(shipped_at=datetime(2026, 3, 9, 3, 0, tzinfo=UTC)))
        await db.commit()

    revenue = (await _overview(client, h, date_from="2026-03-11", date_to="2026-03-12"))["revenue"]
    assert [D(p["b2c"]) for p in revenue["series"]] == [1000, 0]
    assert D(revenue["previous_total"]) == 4000    # 2 ngày liền trước: 9 và 10
    assert D((await _overview(client, h, date_from="2026-03-10", date_to="2026-03-10"))["revenue"]["total"]) == 0


async def test_long_ranges_group_by_week_then_month_and_bad_ranges_are_rejected(client):
    h, _ = await _setup(client)
    week = await _overview(client, h, date_from="2026-01-01", date_to="2026-02-15")
    assert week["granularity"] == "week"
    assert [p["period_start"] for p in week["revenue"]["series"][:2]] == ["2026-01-01", "2026-01-05"]
    month = await _overview(client, h, date_from="2026-01-15", date_to="2026-12-31")
    assert month["granularity"] == "month" and len(month["harvest"]["series"]) == 12

    for params in ({"date_from": "2026-02-02", "date_to": "2026-02-01"},
                   {"date_from": "2020-01-01", "date_to": "2026-01-01"},
                   {"date_from": "0001-01-01", "date_to": "0001-01-02"},
                   {"date_to": "0001-01-01"}):
        assert (await client.get("/api/v1/dashboard", headers=h, params=params)).status_code == 422, params


async def test_stock_lists_lots_needing_attention_first(client, session_factory):
    h, cat = await _setup(client)
    wh = await _warehouse(client, h, "TP")
    bad = await _warehouse(client, h, "LOI", "defective")
    a = await _product(client, h, cat, "A")
    fine = await _receive(client, h, a, wh, 5)
    near = await _receive(client, h, a, wh, 5, days=10)
    expired = await _receive(client, h, a, wh, 5)
    broken = await _receive(client, h, a, bad, 5)
    async with session_factory() as db:
        await db.execute(update(InventoryLot).where(InventoryLot.id == expired["id"])
                         .values(expiry_date=today_vn() - timedelta(days=1)))
        await db.commit()

    stock = (await _overview(client, h))["stock"]
    assert (stock["lot_count"], stock["near_expiry_count"], stock["expired_count"],
            stock["defective_count"]) == (4, 1, 1, 1)
    assert [(x["lot_id"], x["status"]) for x in stock["lots"]] == [
        (expired["id"], "expired"), (near["id"], "near_expiry"), (fine["id"], "ok"), (broken["id"], "defective")]


async def test_stock_screen_is_capped_but_counts_and_excel_cover_every_lot(client):
    h, cat = await _setup(client)
    wh = await _warehouse(client, h, "TP")
    a = await _product(client, h, cat, "A")
    for days in range(100, 112):
        await _receive(client, h, a, wh, "2.5" if days == 100 else 3, days=days)

    stock = (await _overview(client, h))["stock"]
    assert (stock["lot_count"], len(stock["lots"])) == (12, 10)

    r = await client.get("/api/v1/dashboard/export", headers=h)
    sheet = load_workbook(BytesIO(r.content))["Tồn theo lô"]
    assert sheet.max_row == 13
    # số lẻ giữ phần thập phân, số tròn không để dấu thừa
    assert (sheet["G2"].value, sheet["G2"].number_format) == (2.5, "#,##0.###")
    assert (sheet["G3"].value, sheet["G3"].number_format) == (3, "#,##0")


async def _batch(client, h, cat, bags=1000):
    material = await _product(client, h, cat, "NL", product_type="substrate_material")
    formula = (await client.post("/api/v1/batches/formulas", headers=h, json={
        "name": "CT", "base_bag_count": 1000, "items": [{"product_id": material["id"], "quantity": "1"}]})).json()
    batch = (await client.post("/api/v1/batches", headers=h,
                               json={"formula_id": formula["id"], "strain_source": "VCD-F1", "bag_count": bags})).json()
    for to in ("hap_121", "uom_soi", "ra_qua_the", "thu_hoach"):
        r = await client.post(f"/api/v1/batches/{batch['id']}/advance", headers=h,
                              json={"to_status": to, "rejected_bags": 40 if to == "ra_qua_the" else 0})
        assert r.status_code == 200, r.text
    return batch


async def test_harvest_and_clean_rate(client):
    h, cat = await _setup(client)
    batch = await _batch(client, h, cat)
    base = f"/api/v1/batches/{batch['id']}"
    for kg in ("5.2", "3.3"):
        r = await client.post(f"{base}/harvests", headers=h, json={"fresh_kg": kg})
        assert r.status_code == 201, r.text
    r = await client.post(f"{base}/drying-runs", headers=h, json={
        "harvest_ids": [r.json()["harvests"][0]["id"]], "started_date": r.json()["harvests"][0]["harvest_date"],
        "duration_hours": "18", "temperature_c": "25", "final_moisture_percent": "10", "dry_kg": "2"})
    assert r.status_code == 201, r.text

    data = await _overview(client, h)
    assert (D(data["harvest"]["fresh_kg"]), D(data["harvest"]["dry_kg"])) == (D("8.5"), 2)
    assert D(data["harvest"]["series"][-1]["fresh_kg"]) == D("8.5")
    clean = data["clean_rate"]
    assert (clean["batch_count"], clean["bag_count"], clean["rejected_bag_count"]) == (1, 1000, 40)
    assert D(clean["clean_percent"]) == D("96.0")
    assert clean["batches"][0]["loss_warning"] is True and clean["warning_count"] == 1

    # lô chưa bắt đầu trong khoảng đang xem thì không tính
    past = await _overview(client, h, date_from="2020-01-01", date_to="2020-01-31")
    assert past["clean_rate"]["clean_percent"] is None and D(past["harvest"]["fresh_kg"]) == 0


async def test_each_role_sees_only_its_sections(client):
    await _setup(client)
    seen = {}
    for email in (THUKHO, KTV, KETOAN, SALES):
        data = await _overview(client, await auth_headers(client, email))
        seen[email] = (
            tuple(data[k] is not None for k in ("revenue", "stock", "harvest", "clean_rate")), data["export_sections"])
    assert seen[THUKHO] == ((False, True, True, True), ["stock"])
    assert seen[KTV] == ((False, True, True, True), [])
    assert seen[KETOAN] == ((True, True, True, True), ["revenue"])
    assert seen[SALES] == ((True, True, False, False), [])
    assert (await client.get("/api/v1/dashboard")).status_code == 401


async def test_export_follows_permissions_and_keeps_text_as_text(client, session_factory):
    h, cat = await _setup(client)
    wh = await _warehouse(client, h, "TP")
    evil = await _product(client, h, cat, "A", name='=HYPERLINK("http://x","bam")')
    await _receive(client, h, evil, wh, 10)
    await _order(client, h, evil, 2, 1500)

    async def sheets(email_or_headers):
        headers = email_or_headers if isinstance(email_or_headers, dict) else await auth_headers(client, email_or_headers)
        r = await client.get("/api/v1/dashboard/export", headers=headers)
        assert r.status_code == 200, r.text
        assert "attachment; filename=" in r.headers["content-disposition"]
        return load_workbook(BytesIO(r.content))

    book = await sheets(h)
    assert book.sheetnames == ["Tổng hợp", "Doanh thu", "Bán chạy", "Tồn theo lô", "Thu hoạch", "Sạch mốc"]
    cell = book["Bán chạy"]["B2"]
    assert cell.data_type == "s" and cell.value.startswith("=HYPERLINK")
    assert book["Tồn theo lô"]["D2"].data_type == "s"
    assert book["Bán chạy"]["E2"].value == 3000

    # Thủ kho chỉ có quyền xuất phần kho
    assert (await sheets(THUKHO)).sheetnames == ["Tổng hợp", "Tồn theo lô"]
    for email in (SALES, KTV):
        r = await client.get("/api/v1/dashboard/export", headers=await auth_headers(client, email))
        assert r.status_code == 403, email

    async with session_factory() as db:
        logged = (await db.scalars(select(AuditLog).where(AuditLog.action == "export_report"))).all()
    assert len(logged) == 2 and logged[1].after == {"sections": ["stock"]}
