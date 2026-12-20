from tests.conftest import ADMIN, KTV, SALES, THUKHO, auth_headers


async def _admin(client):
    return await auth_headers(client, ADMIN[0], ADMIN[1])


async def _setup_cat_and_sku(client, h, cat_code="SL", sku="VCD-100G", unit="hộp"):
    rc = await client.post("/api/v1/product-categories", headers=h, json={"code": cat_code, "name": f"Danh mục {cat_code}"})
    assert rc.status_code == 201, rc.text
    cid = rc.json()["id"]
    rp = await client.post("/api/v1/products", headers=h, json={
        "sku": sku, "gtin": "8938556001012" if sku == "VCD-100G" else None,
        "name": f"SKU {sku}", "category_id": cid, "unit": unit, "product_type": "finished_good",
    })
    assert rp.status_code == 201, rp.text
    return cid, rp.json()["id"]


def _ecom_payload(category_id: int, **over):
    return {
        "category_id": category_id,
        "name": "Nấm Vân Chi Đỏ Sấy Lạnh",
        "slug": "nam-van-chi-do-say-lanh",
        "short_desc": "Sấy lạnh 25°C giữ nguyên hoạt chất",
        "uses": "Tăng đề kháng, hỗ trợ miễn dịch",
        "certifications": ["GACP-WHO", "Pasteur"],
        "is_combo": False,
        "default_batch_code": "VCD-2026-012",
        "is_published": True,
        **over,
    }


async def test_ecom_catalog_rbac_permissions(client):
    h_admin = await _admin(client)
    cid, _ = await _setup_cat_and_sku(client, h_admin)

    # KTV không có quyền ecom -> 403 cả GET lẫn POST
    h_ktv = await auth_headers(client, KTV)
    assert (await client.get("/api/v1/admin/ecom-products", headers=h_ktv)).status_code == 403
    assert (await client.post("/api/v1/admin/ecom-products", headers=h_ktv, json=_ecom_payload(cid))).status_code == 403

    # THUKHO chỉ có ecom:view -> 200 GET, 403 POST
    h_tk = await auth_headers(client, THUKHO)
    assert (await client.get("/api/v1/admin/ecom-products", headers=h_tk)).status_code == 200
    assert (await client.post("/api/v1/admin/ecom-products", headers=h_tk, json=_ecom_payload(cid))).status_code == 403

    # SALES có FULL ecom -> 201 POST
    h_sales = await auth_headers(client, SALES)
    r = await client.post("/api/v1/admin/ecom-products", headers=h_sales, json=_ecom_payload(cid))
    assert r.status_code == 201, r.text


async def test_ecom_product_crud_and_duplicate_slug_conflict(client):
    h = await _admin(client)
    cid, _ = await _setup_cat_and_sku(client, h)

    r = await client.post("/api/v1/admin/ecom-products", headers=h, json=_ecom_payload(cid))
    assert r.status_code == 201, r.text
    eid = r.json()["id"]

    # Trùng slug -> 409
    r_dup = await client.post("/api/v1/admin/ecom-products", headers=h, json=_ecom_payload(cid, name="Khác"))
    assert r_dup.status_code == 409

    # Danh mục không tồn tại -> 422
    assert (await client.post("/api/v1/admin/ecom-products", headers=h,
                              json=_ecom_payload(999, slug="sp-khac"))).status_code == 422

    # Slug sai định dạng -> 422
    assert (await client.post("/api/v1/admin/ecom-products", headers=h,
                              json=_ecom_payload(cid, slug="Slug Có Dấu"))).status_code == 422

    # Cập nhật & xóa
    r_upd = await client.patch(f"/api/v1/admin/ecom-products/{eid}", headers=h, json={"name": "Nấm Sấy Lạnh Mới"})
    assert r_upd.status_code == 200 and r_upd.json()["name"] == "Nấm Sấy Lạnh Mới"
    assert (await client.delete(f"/api/v1/admin/ecom-products/{eid}", headers=h)).status_code == 204


async def test_variants_and_combo_crud(client):
    h = await _admin(client)
    cid, pid1 = await _setup_cat_and_sku(client, h, "SL", "VCD-100G")
    _, pid2 = await _setup_cat_and_sku(client, h, "TRA", "VCD-TRA-30T")

    ep1 = (await client.post("/api/v1/admin/ecom-products", headers=h, json=_ecom_payload(cid))).json()
    ep2 = (await client.post("/api/v1/admin/ecom-products", headers=h,
                             json=_ecom_payload(cid, name="Trà 30 túi", slug="tra-30-tui"))).json()
    combo = (await client.post("/api/v1/admin/ecom-products", headers=h,
                               json=_ecom_payload(cid, name="Combo", slug="combo-1", is_combo=True))).json()

    v1 = (await client.post(f"/api/v1/admin/ecom-products/{ep1['id']}/variants", headers=h, json={
        "product_id": pid1, "pack_label": "Hộp 100g", "weight_grams": 100,
        "retail_price": "450000", "compare_at_price": "520000",
        "b2b_tiers": [{"min_qty": 10, "tier_1": "390000"}],
    })).json()
    assert v1["sku"] == "VCD-100G"

    # Trùng pack_label trên cùng sản phẩm -> 409
    assert (await client.post(f"/api/v1/admin/ecom-products/{ep1['id']}/variants", headers=h, json={
        "product_id": pid1, "pack_label": "Hộp 100g", "weight_grams": 100, "retail_price": "450000",
    })).status_code == 409

    # compare_at_price < retail_price -> 422
    assert (await client.post(f"/api/v1/admin/ecom-products/{ep1['id']}/variants", headers=h, json={
        "product_id": pid1, "pack_label": "Hộp 250g", "weight_grams": 250,
        "retail_price": "500000", "compare_at_price": "400000",
    })).status_code == 422

    v2 = (await client.post(f"/api/v1/admin/ecom-products/{ep2['id']}/variants", headers=h, json={
        "product_id": pid2, "pack_label": "Hộp 30 túi", "weight_grams": 90, "retail_price": "180000",
    })).json()

    # Thêm thành phần vào SP không phải combo -> 422
    assert (await client.post(f"/api/v1/admin/ecom-products/{ep1['id']}/combo-items", headers=h,
                              json={"component_variant_id": v2["id"], "quantity": 1})).status_code == 422

    # Thêm thành phần vào Combo -> 201, thêm trùng -> 409
    r_ci = await client.post(f"/api/v1/admin/ecom-products/{combo['id']}/combo-items", headers=h,
                             json={"component_variant_id": v1["id"], "quantity": 1})
    assert r_ci.status_code == 201
    assert (await client.post(f"/api/v1/admin/ecom-products/{combo['id']}/combo-items", headers=h,
                              json={"component_variant_id": v1["id"], "quantity": 2})).status_code == 409
    ci_id = r_ci.json()["id"]
    assert (await client.delete(f"/api/v1/admin/ecom-products/{combo['id']}/combo-items/{ci_id}", headers=h)).status_code == 204


async def test_public_storefront_filters_and_slug(client):
    h = await _admin(client)
    cid1, pid1 = await _setup_cat_and_sku(client, h, "SL", "VCD-100G")
    cid2, pid2 = await _setup_cat_and_sku(client, h, "TRA", "VCD-TRA-30T")

    ep1 = (await client.post("/api/v1/admin/ecom-products", headers=h, json=_ecom_payload(cid1))).json()
    ep2 = (await client.post("/api/v1/admin/ecom-products", headers=h, json=_ecom_payload(
        cid2, name="Trà Thảo Dược", slug="tra-thao-duoc", uses="Thanh nhiệt", certifications=["GACP-WHO"],
    ))).json()
    await client.post("/api/v1/admin/ecom-products", headers=h, json=_ecom_payload(
        cid1, name="SP Ẩn", slug="sp-an", is_published=False,
    ))

    await client.post(f"/api/v1/admin/ecom-products/{ep1['id']}/variants", headers=h, json={
        "product_id": pid1, "pack_label": "Hộp 100g", "weight_grams": 100, "retail_price": "450000",
    })
    await client.post(f"/api/v1/admin/ecom-products/{ep2['id']}/variants", headers=h, json={
        "product_id": pid2, "pack_label": "Hộp 30 túi", "weight_grams": 90, "retail_price": "180000",
    })

    # Public không cần token; SP ẩn không xuất hiện
    all_pub = (await client.get("/api/v1/ecom/products")).json()
    assert len(all_pub) == 2
    assert (await client.get("/api/v1/ecom/products/sp-an")).status_code == 404

    # Lọc theo danh mục, chứng nhận, khoảng giá, khối lượng, từ khóa
    assert len((await client.get("/api/v1/ecom/products?category_code=TRA")).json()) == 1
    assert len((await client.get("/api/v1/ecom/products?certification=Pasteur")).json()) == 1
    assert len((await client.get("/api/v1/ecom/products?min_price=200000&max_price=500000")).json()) == 1
    assert len((await client.get("/api/v1/ecom/products?weight_grams=90")).json()) == 1
    assert len((await client.get("/api/v1/ecom/products?search=VCD-TRA-30T")).json()) == 1

    # Chi tiết theo slug & danh mục công khai
    detail = (await client.get("/api/v1/ecom/products/nam-van-chi-do-say-lanh")).json()
    assert detail["variants"][0]["retail_price"] == "450000.00"
    cats = (await client.get("/api/v1/ecom/categories")).json()
    assert len(cats) == 2
