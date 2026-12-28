"""FR-ERP-02: BOM đóng gói hộp/thùng, xuất và hoàn bao bì theo lô thành phẩm."""
from datetime import date, timedelta

from tests.conftest import ADMIN, KTV, SALES, THUKHO, auth_headers

EXPIRY = (date.today() + timedelta(days=365)).isoformat()


async def _setup(client):
    h = await auth_headers(client, *ADMIN)
    category = (await client.post("/api/v1/product-categories", headers=h, json={"code": "TP", "name": "TP"})).json()
    ids = {}
    for sku, kind, unit in (("TP-HOP", "finished_good", "hộp"), ("BB-HOP", "finished_packaging", "cái"),
                            ("BB-THUNG", "finished_packaging", "thùng"), ("NL-1", "substrate_material", "kg")):
        r = await client.post("/api/v1/products", headers=h, json={
            "sku": sku, "name": sku, "category_id": category["id"], "unit": unit, "product_type": kind})
        ids[sku] = r.json()["id"]
    wh = (await client.post("/api/v1/warehouses", headers=h,
                            json={"code": "K1", "name": "Kho", "kind": "packaging"})).json()["id"]
    return h, ids, wh


def _bom(ids, **extra):
    return {"product_id": ids["TP-HOP"], "base_quantity": 20, "items": [
        {"product_id": ids["BB-HOP"], "quantity": "20"}, {"product_id": ids["BB-THUNG"], "quantity": "1"}], **extra}


async def _receive(client, h, pid, wid, quantity):
    r = await client.post("/api/v1/inventory/lots/receive", headers=h, json={
        "product_id": pid, "warehouse_id": wid, "quantity": quantity, "expiry_date": EXPIRY})
    assert r.status_code == 201, r.text
    return r.json()


async def _stock(client, h):
    rows = (await client.get("/api/v1/inventory/lots", headers=h, params={"include_empty": True})).json()
    out = {}
    for row in rows:
        out[row["sku"]] = out.get(row["sku"], 0) + float(row["quantity_on_hand"])
    return out


async def test_bom_crud_and_validation(client):
    h, ids, _ = await _setup(client)
    bad = [
        _bom(ids, product_id=ids["BB-HOP"]),                                   # đích không phải thành phẩm
        _bom(ids, items=[{"product_id": ids["NL-1"], "quantity": "1"}]),       # dòng không phải bao bì
        _bom(ids, items=[{"product_id": ids["BB-HOP"], "quantity": "0"}]),
        _bom(ids, items=[{"product_id": ids["BB-HOP"], "quantity": "1"}] * 2),
        _bom(ids, base_quantity=0),
        _bom(ids, items=[]),
    ]
    for body in bad:
        r = await client.post("/api/v1/packaging-boms", headers=h, json=body)
        assert r.status_code == 422, r.text
    r = await client.post("/api/v1/packaging-boms", headers=h, json=_bom(ids))
    assert r.status_code == 201, r.text
    bom = r.json()
    assert [i["sku"] for i in bom["items"]] == ["BB-HOP", "BB-THUNG"]
    assert (await client.post("/api/v1/packaging-boms", headers=h, json=_bom(ids))).status_code == 409
    r = await client.put(f"/api/v1/packaging-boms/{bom['id']}", headers=h, json=_bom(ids, base_quantity=10))
    assert r.status_code == 200 and r.json()["base_quantity"] == 10

    for email in (KTV, SALES):
        other = await auth_headers(client, email)
        assert (await client.get("/api/v1/packaging-boms", headers=other)).status_code == 200
        assert (await client.post("/api/v1/packaging-boms", headers=other, json=_bom(ids))).status_code == 403
    assert (await client.delete(f"/api/v1/packaging-boms/{bom['id']}", headers=h)).status_code == 204
    assert (await client.get("/api/v1/packaging-boms", headers=h)).json() == []


async def test_issue_rounds_up_once_and_return_restores(client):
    h, ids, wid = await _setup(client)
    finished = await _receive(client, h, ids["TP-HOP"], wid, "30")
    await _receive(client, h, ids["BB-HOP"], wid, "100")
    url = f"/api/v1/inventory/lots/{finished['id']}/packaging"

    assert (await client.get(url, headers=h)).json() == {"issued": False, "has_bom": False, "items": []}
    assert (await client.post(url, headers=h)).status_code == 422
    await client.post("/api/v1/packaging-boms", headers=h, json=_bom(ids))

    # thiếu thùng: không trừ gì cả, kể cả dòng hộp đủ hàng
    r = await client.post(url, headers=h)
    assert r.status_code == 422 and "BB-THUNG" in r.text
    assert (await _stock(client, h))["BB-HOP"] == 100

    await _receive(client, h, ids["BB-THUNG"], wid, "5")
    preview = (await client.get(url, headers=h)).json()
    assert [(i["sku"], float(i["quantity"]), float(i["available"])) for i in preview["items"]] == [
        ("BB-HOP", 30, 100), ("BB-THUNG", 2, 5)]          # 30 hộp -> 2 thùng

    thukho = await auth_headers(client, THUKHO)
    r = await client.post(url, headers=thukho)
    assert r.status_code == 200 and r.json()["issued"], r.text
    assert (await client.post(url, headers=thukho)).status_code == 409
    stock = await _stock(client, h)
    assert (stock["BB-HOP"], stock["BB-THUNG"], stock["TP-HOP"]) == (70, 3, 30)
    rows = (await client.get("/api/v1/inventory/lots", headers=h)).json()
    assert [r["packaging_issued"] for r in rows if r["sku"] == "TP-HOP"] == [True]

    # đang tính bao bì theo số lượng này nên không xóa / sửa số lượng lô thành phẩm
    lot_url = f"/api/v1/inventory/lots/{finished['id']}"
    assert (await client.delete(lot_url, headers=h)).status_code == 409
    r = await client.put(lot_url, headers=h, json={"warehouse_id": wid, "expiry_date": EXPIRY, "quantity": "40"})
    assert r.status_code == 409

    r = await client.delete(url, headers=thukho)
    assert r.status_code == 200 and not r.json()["issued"], r.text
    assert (await client.delete(url, headers=thukho)).status_code == 409
    stock = await _stock(client, h)
    assert (stock["BB-HOP"], stock["BB-THUNG"]) == (100, 5)

    # hoàn rồi thì sửa được và xuất lại theo số mới
    r = await client.put(lot_url, headers=h, json={"warehouse_id": wid, "expiry_date": EXPIRY, "quantity": "40"})
    assert r.status_code == 200, r.text
    assert (await client.post(url, headers=h)).status_code == 200
    assert (await _stock(client, h))["BB-HOP"] == 60
    assert (await client.delete(url, headers=h)).status_code == 200
    assert (await client.delete(lot_url, headers=h)).status_code == 204


async def test_only_finished_goods_and_permissions(client):
    h, ids, wid = await _setup(client)
    raw = await _receive(client, h, ids["BB-HOP"], wid, "10")
    assert (await client.post(f"/api/v1/inventory/lots/{raw['id']}/packaging", headers=h)).status_code == 422
    finished = await _receive(client, h, ids["TP-HOP"], wid, "5")
    ktv = await auth_headers(client, KTV)
    url = f"/api/v1/inventory/lots/{finished['id']}/packaging"
    assert (await client.get(url, headers=ktv)).status_code == 200
    assert (await client.post(url, headers=ktv)).status_code == 403
    assert (await client.delete(url, headers=ktv)).status_code == 403
