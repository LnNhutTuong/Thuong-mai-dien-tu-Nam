from tests.conftest import ADMIN, KTV, SALES, THUKHO, auth_headers


async def _admin(client):
    return await auth_headers(client, ADMIN[0], ADMIN[1])


async def _cat(client, h, code="NL", name="Nguyên liệu"):
    r = await client.post("/api/v1/product-categories", headers=h, json={"code": code, "name": name})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def _prod(category_id, **over):
    return {"sku": "NL-LOINGO", "gtin": None, "name": "Lõi ngô nghiền", "category_id": category_id,
            "unit": "kg", "spec": None, "is_active": True, **over}


async def test_category_crud_and_delete_blocked_when_has_products(client):
    h = await _admin(client)
    cid = await _cat(client, h)
    r = await client.put(f"/api/v1/product-categories/{cid}", headers=h,
                         json={"code": "NL", "name": "Nguyên liệu thô", "is_active": True})
    assert r.status_code == 200 and r.json()["name"] == "Nguyên liệu thô"
    pid = (await client.post("/api/v1/products", headers=h, json=_prod(cid))).json()["id"]
    assert (await client.get("/api/v1/product-categories", headers=h)).json()[0]["product_count"] == 1
    assert (await client.delete(f"/api/v1/product-categories/{cid}", headers=h)).status_code == 409
    assert (await client.delete(f"/api/v1/products/{pid}", headers=h)).status_code == 204
    assert (await client.delete(f"/api/v1/product-categories/{cid}", headers=h)).status_code == 204


async def test_duplicate_category_code_conflict(client):
    h = await _admin(client)
    await _cat(client, h)
    r = await client.post("/api/v1/product-categories", headers=h, json={"code": "NL", "name": "Khác"})
    assert r.status_code == 409


async def test_product_crud_returns_category_name(client):
    h = await _admin(client)
    cid = await _cat(client, h)
    r = await client.post("/api/v1/products", headers=h, json=_prod(cid, spec="bao 25kg"))
    assert r.status_code == 201 and r.json()["category_name"] == "Nguyên liệu"
    pid = r.json()["id"]
    r = await client.put(f"/api/v1/products/{pid}", headers=h, json=_prod(cid, name="Lõi ngô (đã sửa)"))
    assert r.status_code == 200 and r.json()["name"] == "Lõi ngô (đã sửa)"


async def test_duplicate_sku_and_gtin_conflict(client):
    h = await _admin(client)
    cid = await _cat(client, h)
    gtin = "8938556001012"
    assert (await client.post("/api/v1/products", headers=h, json=_prod(cid, gtin=gtin))).status_code == 201
    assert (await client.post("/api/v1/products", headers=h, json=_prod(cid, sku="KHAC", gtin=gtin))).status_code == 409
    assert (await client.post("/api/v1/products", headers=h, json=_prod(cid))).status_code == 409  # trùng SKU


async def test_gtin_validation_and_blank_is_null(client):
    h = await _admin(client)
    cid = await _cat(client, h)
    assert (await client.post("/api/v1/products", headers=h, json=_prod(cid, gtin="123"))).status_code == 422
    assert (await client.post("/api/v1/products", headers=h, json=_prod(cid, gtin="abcdefghijklm"))).status_code == 422
    r = await client.post("/api/v1/products", headers=h, json=_prod(cid, gtin="  "))
    assert r.status_code == 201 and r.json()["gtin"] is None


async def test_unknown_category_is_422(client):
    h = await _admin(client)
    assert (await client.post("/api/v1/products", headers=h, json=_prod(999))).status_code == 422


async def test_filter_and_search(client):
    h = await _admin(client)
    nl, tp = await _cat(client, h), await _cat(client, h, "TP", "Thành phẩm")
    await client.post("/api/v1/products", headers=h, json=_prod(nl))
    await client.post("/api/v1/products", headers=h, json=_prod(tp, sku="NAM-100G", name="Nấm sấy lạnh 100g", unit="hộp"))
    assert len((await client.get("/api/v1/products", headers=h)).json()) == 2
    assert len((await client.get(f"/api/v1/products?category_id={tp}", headers=h)).json()) == 1
    r = (await client.get("/api/v1/products?search=nấm", headers=h)).json()
    assert len(r) == 1 and r[0]["sku"] == "NAM-100G"


async def test_permissions(client):
    admin = await _admin(client)
    cid = await _cat(client, admin)
    for email in (KTV, SALES):  # chỉ warehouse:view
        h = await auth_headers(client, email)
        assert (await client.get("/api/v1/products", headers=h)).status_code == 200
        assert (await client.post("/api/v1/products", headers=h, json=_prod(cid))).status_code == 403
        assert (await client.post("/api/v1/product-categories", headers=h,
                                  json={"code": "X", "name": "X"})).status_code == 403
    h = await auth_headers(client, THUKHO)  # FULL kho
    assert (await client.post("/api/v1/products", headers=h, json=_prod(cid, sku="TK-1"))).status_code == 201
