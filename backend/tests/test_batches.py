from decimal import Decimal

from tests.conftest import ADMIN, KTV, QUANLY, auth_headers, harvest_and_dry


async def _setup_formula(client, headers):
    cat = await client.post(
        "/api/v1/product-categories",
        headers=headers,
        json={"code": "NL", "name": "Nguyên liệu", "description": None, "is_active": True},
    )
    assert cat.status_code == 201
    cat_id = cat.json()["id"]

    p1 = await client.post(
        "/api/v1/products",
        headers=headers,
        json={
            "sku": "VCD-NL-MUNCUA",
            "gtin": None,
            "name": "Mùn cưa cao su",
            "category_id": cat_id,
            "unit": "kg",
            "spec": None,
            "product_type": "substrate_material",
            "is_active": True,
        },
    )
    p2 = await client.post(
        "/api/v1/products",
        headers=headers,
        json={
            "sku": "VCD-NL-CAM",
            "gtin": None,
            "name": "Cám gạo",
            "category_id": cat_id,
            "unit": "kg",
            "spec": None,
            "product_type": "substrate_material",
            "is_active": True,
        },
    )
    assert p1.status_code == 201 and p2.status_code == 201

    f = await client.post(
        "/api/v1/batches/formulas",
        headers=headers,
        json={
            "name": "Công thức chuẩn 1000",
            "base_bag_count": 1000,
            "items": [
                {"product_id": p1.json()["id"], "quantity": "500"},
                {"product_id": p2.json()["id"], "quantity": "50"},
            ],
        },
    )
    assert f.status_code == 201
    return f.json(), p1.json()["id"], p2.json()["id"]


async def test_create_batch_scales_and_snapshots_bom(client):
    h = await auth_headers(client, ADMIN[0], ADMIN[1])
    formula, p1_id, p2_id = await _setup_formula(client, h)

    wh = await client.post(
        "/api/v1/warehouses",
        headers=h,
        json={"code": "NHA-NAM-1", "name": "Nhà nấm 1", "kind": "raw_material", "description": None, "is_active": True},
    )
    assert wh.status_code == 201
    wid = wh.json()["id"]
    b = await client.post(f"/api/v1/warehouses/{wid}/bins", headers=h, json={"code": "K1"})
    assert b.status_code == 201
    bid = b.json()["id"]

    r1 = await client.post(
        "/api/v1/batches",
        headers=h,
        json={
            "formula_id": formula["id"], "strain_source": "VCD-F1",
            "bag_count": 2500,
            "warehouse_id": wid,
            "bin_id": bid,
            "start_date": "2026-12-21",
            "expected_end_date": "2027-02-15",
            "note": "Lô thử nghiệm",
        },
    )
    assert r1.status_code == 201
    b1 = r1.json()
    assert b1["batch_code"] == "VCD-2026-001"
    assert b1["status"] == "phoi_tron"
    assert b1["active_bag_count"] == 2500
    assert Decimal(b1["items"][0]["required_quantity"]) == Decimal("1250")
    assert Decimal(b1["items"][1]["required_quantity"]) == Decimal("125")
    assert len(b1["stage_logs"]) == 1

    # Sửa công thức sau khi tạo lô không làm đổi snapshot của lô cũ
    upd = await client.put(
        f"/api/v1/batches/formulas/{formula['id']}",
        headers=h,
        json={
            "name": "Công thức đã đổi",
            "base_bag_count": 1000,
            "items": [{"product_id": p1_id, "quantity": "999"}],
        },
    )
    assert upd.status_code == 200
    b1_after = (await client.get(f"/api/v1/batches/{b1['id']}", headers=h)).json()
    assert b1_after["formula_name"] == "Công thức chuẩn 1000"
    assert len(b1_after["items"]) == 2
    assert Decimal(b1_after["items"][0]["required_quantity"]) == Decimal("1250")

    # Ngày dự kiến phải sau ngày bắt đầu (không cho bằng ngày bắt đầu)
    same_end = await client.post(
        "/api/v1/batches",
        headers=h,
        json={
            "formula_id": formula["id"], "strain_source": "VCD-F1",
            "bag_count": 1000,
            "start_date": "2026-12-21",
            "expected_end_date": "2026-12-21",
        },
    )
    assert same_end.status_code == 422

    # Tạo lô thứ 2 cùng năm -> VCD-2026-002
    r2 = await client.post(
        "/api/v1/batches",
        headers=h,
        json={"formula_id": formula["id"], "strain_source": "VCD-F1", "bag_count": 1000, "start_date": "2026-12-21"},
    )
    assert r2.status_code == 201
    assert r2.json()["batch_code"] == "VCD-2026-002"
    assert (await client.delete(f"/api/v1/batches/{r2.json()['id']}", headers=h)).status_code == 204


async def test_batch_six_stage_sequential_flow_and_guards(client):
    h = await auth_headers(client, QUANLY)
    admin_h = await auth_headers(client, ADMIN[0], ADMIN[1])
    formula, _, _ = await _setup_formula(client, admin_h)

    created = await client.post(
        "/api/v1/batches",
        headers=h,
        json={"formula_id": formula["id"], "strain_source": "VCD-F1", "bag_count": 1000, "start_date": "2026-12-21"},
    )
    assert created.status_code == 201
    bid = created.json()["id"]

    # Không cho nhảy cóc từ phoi_tron -> uom_soi
    jump = await client.post(
        f"/api/v1/batches/{bid}/advance",
        headers=h,
        json={"to_status": "uom_soi", "rejected_bags": 0},
    )
    assert jump.status_code == 422

    stages = [
        ("hap_121", 10, None, None),
        ("uom_soi", 20, None, None),
        ("ra_qua_the", 15, None, None),
        ("thu_hoach", 5, None, None),
        ("say_lanh_dong_goi", 0, None, None),
    ]
    for to_status, rej, fresh, dry in stages:
        if to_status == "say_lanh_dong_goi":
            await harvest_and_dry(client, h, bid, fresh_kg="180.500", dry_kg="22.400")
        res = await client.post(
            f"/api/v1/batches/{bid}/advance",
            headers=h,
            json={
                "to_status": to_status,
                "rejected_bags": rej,
                "fresh_yield_kg": fresh,
                "dry_yield_kg": dry,
                "note": f"Chuyển sang {to_status}",
            },
        )
        assert res.status_code == 200

    final_b = res.json()
    assert final_b["status"] == "say_lanh_dong_goi"
    assert final_b["rejected_bag_count"] == 50
    assert final_b["active_bag_count"] == 950
    assert Decimal(final_b["fresh_yield_kg"]) == Decimal("180.500")
    assert Decimal(final_b["dry_yield_kg"]) == Decimal("22.400")
    assert final_b["actual_end_date"] is not None
    assert len(final_b["stage_logs"]) == 6

    # Cho phép xóa lô ở bất kỳ chặng nào (kèm audit)
    assert (await client.delete(f"/api/v1/batches/{bid}", headers=h)).status_code == 204
    assert (await client.get(f"/api/v1/batches/{bid}", headers=h)).status_code == 404

    # KTV chỉ có quyền xem
    ktv_h = await auth_headers(client, KTV)
    assert (await client.get("/api/v1/batches", headers=ktv_h)).status_code == 200
    assert (
        await client.post(
            "/api/v1/batches",
            headers=ktv_h,
            json={"formula_id": formula["id"], "strain_source": "VCD-F1", "bag_count": 500},
        )
    ).status_code == 403
