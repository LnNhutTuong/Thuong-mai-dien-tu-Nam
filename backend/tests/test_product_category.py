"""Danh mục chỉ bắt buộc với thành phẩm; nguyên liệu, bao bì... không cần."""
from tests.conftest import ADMIN, auth_headers


async def _admin(client):
    return await auth_headers(client, ADMIN[0], ADMIN[1])


async def _cat(client, h):
    r = await client.post("/api/v1/product-categories", headers=h, json={"code": "SAY-LANH", "name": "Sấy lạnh"})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def _body(sku, kind, **over):
    return {"sku": sku, "name": sku, "unit": "kg", "product_type": kind, **over}


async def test_non_finished_goods_need_no_category(client):
    h = await _admin(client)
    for i, kind in enumerate(("substrate_material", "spawn_supply", "finished_packaging", "other")):
        r = await client.post("/api/v1/products", headers=h, json=_body(f"SP-{i}", kind))
        assert r.status_code == 201, r.text
        assert r.json()["category_id"] is None and r.json()["category_name"] is None
    # hàng không có danh mục vẫn phải hiện trong danh sách
    assert len((await client.get("/api/v1/products", headers=h)).json()) == 4


async def test_finished_good_requires_category(client):
    h = await _admin(client)
    r = await client.post("/api/v1/products", headers=h, json=_body("TP-1", "finished_good"))
    assert r.status_code == 422 and "danh mục" in r.text
    cid = await _cat(client, h)
    r = await client.post("/api/v1/products", headers=h, json=_body("TP-1", "finished_good", category_id=cid))
    assert r.status_code == 201 and r.json()["category_name"] == "Sấy lạnh"
    pid = r.json()["id"]
    r = await client.put(f"/api/v1/products/{pid}", headers=h, json=_body("TP-1", "finished_good"))
    assert r.status_code == 422
    assert (await client.get("/api/v1/products", headers=h)).json()[0]["category_id"] == cid


async def test_category_can_be_cleared_when_type_changes(client):
    h = await _admin(client)
    cid = await _cat(client, h)
    r = await client.post("/api/v1/products", headers=h, json=_body("NL-1", "substrate_material", category_id=cid))
    pid = r.json()["id"]
    r = await client.put(f"/api/v1/products/{pid}", headers=h,
                         json=_body("NL-1", "substrate_material", category_id=None))
    assert r.status_code == 200, r.text
    assert r.json()["category_id"] is None
    # danh mục không còn hàng nào thì xóa được
    assert (await client.delete(f"/api/v1/product-categories/{cid}", headers=h)).status_code == 204
