from decimal import Decimal

from tests.conftest import ADMIN, KTV, QUANLY, THUKHO, auth_headers, harvest_and_dry


async def _seed_base(client, admin_h):
    cat = await client.post(
        "/api/v1/product-categories",
        headers=admin_h,
        json={"code": "NL", "name": "Nguyên liệu", "description": None, "is_active": True},
    )
    assert cat.status_code == 201
    cid = cat.json()["id"]

    raw_p = await client.post(
        "/api/v1/products",
        headers=admin_h,
        json={
            "sku": "VCD-NL-CAM",
            "gtin": None,
            "name": "Cám gạo",
            "category_id": cid,
            "unit": "kg",
            "spec": None,
            "product_type": "substrate_material",
            "is_active": True,
        },
    )
    bag_p = await client.post(
        "/api/v1/products",
        headers=admin_h,
        json={
            "sku": "VCD-VT-TUI",
            "gtin": None,
            "name": "Túi PP chịu nhiệt",
            "category_id": cid,
            "unit": "cái",
            "spec": None,
            "product_type": "spawn_supply",
            "is_active": True,
        },
    )
    fg_p = await client.post(
        "/api/v1/products",
        headers=admin_h,
        json={
            "sku": "VCD-SL-100G",
            "gtin": None,
            "name": "Nấm Vân Chi Đỏ 100g",
            "category_id": cid,
            "unit": "hộp",
            "spec": "100g",
            "product_type": "finished_good",
            "is_active": True,
        },
    )
    wh = await client.post(
        "/api/v1/warehouses",
        headers=admin_h,
        json={"code": "KHO-NL", "name": "Kho nguyên liệu", "kind": "raw_material", "description": None, "is_active": True},
    )
    wid = wh.json()["id"]
    b = await client.post(f"/api/v1/warehouses/{wid}/bins", headers=admin_h, json={"code": "A1"})
    assert b.status_code == 201
    return raw_p.json()["id"], bag_p.json()["id"], fg_p.json()["id"], wid, b.json()["id"]


async def test_receive_lots_expiry_rules_and_fefo_order(client):
    admin_h = await auth_headers(client, ADMIN[0], ADMIN[1])
    raw_id, bag_id, _, wid, bid = await _seed_base(client, admin_h)
    thukho_h = await auth_headers(client, THUKHO)

    # Không cho nhập hàng đã hết hạn hoặc hết hạn trong hôm nay
    expired = await client.post(
        "/api/v1/inventory/lots/receive",
        headers=thukho_h,
        json={
            "product_id": raw_id,
            "warehouse_id": wid,
            "quantity": "10",
            "received_date": "2026-12-21",
            "expiry_date": "2026-12-21",
        },
    )
    assert expired.status_code == 422

    # Ngày sản xuất không được lớn hơn ngày nhập kho
    bad_mfg = await client.post(
        "/api/v1/inventory/lots/receive",
        headers=thukho_h,
        json={
            "product_id": raw_id,
            "warehouse_id": wid,
            "quantity": "10",
            "received_date": "2026-12-20",
            "mfg_date": "2026-12-21",
            "expiry_date": "2027-06-30",
        },
    )
    assert bad_mfg.status_code == 422

    # Nguyên liệu bắt buộc HSD
    no_exp = await client.post(
        "/api/v1/inventory/lots/receive",
        headers=thukho_h,
        json={
            "product_id": raw_id,
            "warehouse_id": wid,
            "bin_id": bid,
            "quantity": "100",
            "received_date": "2026-12-21",
        },
    )
    assert no_exp.status_code == 422

    # Vật tư phôi (spawn_supply) cho phép bỏ trống HSD & tự sinh LOT-YYYYMMDD-001
    r_bag = await client.post(
        "/api/v1/inventory/lots/receive",
        headers=thukho_h,
        json={
            "product_id": bag_id,
            "warehouse_id": wid,
            "quantity": "5000",
            "received_date": "2026-12-21",
            "supplier_name": "NCC Bao bì A",
        },
    )
    assert r_bag.status_code == 201
    assert r_bag.json()["lot_code"] == "LOT-20261221-001"
    assert Decimal(r_bag.json()["available_quantity"]) == Decimal("5000")

    # Nhập 2 lô nguyên liệu khác HSD -> kiểm tra sắp xếp FEFO (HSD gần nhất lên trước)
    r_late = await client.post(
        "/api/v1/inventory/lots/receive",
        headers=thukho_h,
        json={
            "product_id": raw_id,
            "warehouse_id": wid,
            "lot_code": "NCC-CAM-02",
            "quantity": "200",
            "received_date": "2026-12-21",
            "expiry_date": "2027-06-30",
        },
    )
    r_early = await client.post(
        "/api/v1/inventory/lots/receive",
        headers=thukho_h,
        json={
            "product_id": raw_id,
            "warehouse_id": wid,
            "quantity": "150",
            "received_date": "2026-12-21",
            "expiry_date": "2027-02-15",
        },
    )
    assert r_late.status_code == 201 and r_early.status_code == 201
    assert r_early.json()["lot_code"] == "LOT-20261221-002"

    # Trùng lot_code -> 409
    dup = await client.post(
        "/api/v1/inventory/lots/receive",
        headers=thukho_h,
        json={
            "product_id": raw_id,
            "warehouse_id": wid,
            "lot_code": "NCC-CAM-02",
            "quantity": "50",
            "received_date": "2026-12-21",
            "expiry_date": "2027-05-01",
        },
    )
    assert dup.status_code == 409

    lots = (await client.get("/api/v1/inventory/lots", headers=thukho_h)).json()
    assert [l["lot_code"] for l in lots] == ["LOT-20261221-002", "NCC-CAM-02", "LOT-20261221-001"]

    movements = (await client.get("/api/v1/inventory/movements", headers=thukho_h)).json()
    assert len(movements) == 3
    assert all(m["movement_type"] == "IN" for m in movements)

    # Sửa lô chưa xuất kho (kể cả số lượng) -> cập nhật cả số lượng trên StockMovement
    bag_id_lot = r_bag.json()["id"]
    upd = await client.put(
        f"/api/v1/inventory/lots/{bag_id_lot}",
        headers=thukho_h,
        json={
            "warehouse_id": wid,
            "bin_id": bid,
            "quantity": "4500",
            "supplier_name": "NCC Bao bì B",
            "note": "Đếm lại thực tế",
        },
    )
    assert upd.status_code == 200
    assert Decimal(upd.json()["quantity_on_hand"]) == Decimal("4500")
    assert upd.json()["bin_code"] == "A1"

    mvs_after_upd = (await client.get("/api/v1/inventory/movements", headers=thukho_h)).json()
    bag_mv = next(m for m in mvs_after_upd if m["lot_id"] == bag_id_lot)
    assert Decimal(bag_mv["quantity"]) == Decimal("4500")

    # Xóa lô chưa xuất kho -> xóa luôn dòng IN trong sổ cái
    assert (await client.delete(f"/api/v1/inventory/lots/{bag_id_lot}", headers=thukho_h)).status_code == 204
    lots_after_del = (await client.get("/api/v1/inventory/lots", headers=thukho_h)).json()
    assert all(l["id"] != bag_id_lot for l in lots_after_del)


async def test_receive_finished_good_from_batch_and_permissions(client):
    admin_h = await auth_headers(client, ADMIN[0], ADMIN[1])
    raw_id, _, fg_id, wid, _ = await _seed_base(client, admin_h)
    quanly_h = await auth_headers(client, QUANLY)
    thukho_h = await auth_headers(client, THUKHO)

    f = await client.post(
        "/api/v1/batches/formulas",
        headers=quanly_h,
        json={"name": "CT1", "base_bag_count": 1000, "items": [{"product_id": raw_id, "quantity": "50"}]},
    )
    b = await client.post(
        "/api/v1/batches",
        headers=quanly_h,
        json={"formula_id": f.json()["id"], "strain_source": "VCD-F1", "bag_count": 1000, "start_date": "2026-12-21"},
    )
    bid = b.json()["id"]

    # Chưa hoàn thành chặng 6 -> 422
    early = await client.post(
        "/api/v1/inventory/lots/receive",
        headers=thukho_h,
        json={
            "product_id": fg_id,
            "warehouse_id": wid,
            "production_batch_id": bid,
            "quantity": "120",
            "received_date": "2026-12-21",
            "expiry_date": "2027-12-21",
        },
    )
    assert early.status_code == 422

    for st in ("hap_121", "uom_soi", "ra_qua_the", "thu_hoach", "say_lanh_dong_goi"):
        if st == "say_lanh_dong_goi":
            await harvest_and_dry(client, quanly_h, bid)
        assert (
            await client.post(f"/api/v1/batches/{bid}/advance", headers=quanly_h, json={"to_status": st})
        ).status_code == 200

    ok1 = await client.post(
        "/api/v1/inventory/lots/receive",
        headers=thukho_h,
        json={
            "product_id": fg_id,
            "warehouse_id": wid,
            "production_batch_id": bid,
            "quantity": "120",
            "received_date": "2026-12-21",
            "expiry_date": "2027-12-21",
        },
    )
    assert ok1.status_code == 201
    assert ok1.json()["lot_code"] == "VCD-2026-001"

    ok2 = await client.post(
        "/api/v1/inventory/lots/receive",
        headers=thukho_h,
        json={
            "product_id": fg_id,
            "warehouse_id": wid,
            "production_batch_id": bid,
            "quantity": "80",
            "received_date": "2026-12-21",
            "expiry_date": "2027-12-21",
        },
    )
    assert ok2.status_code == 201
    assert ok2.json()["lot_code"] == "VCD-2026-001-01"

    # KTV chỉ có warehouse:view -> 403 khi nhập kho
    ktv_h = await auth_headers(client, KTV)
    assert (await client.get("/api/v1/inventory/lots", headers=ktv_h)).status_code == 200
    assert (
        await client.post(
            "/api/v1/inventory/lots/receive",
            headers=ktv_h,
            json={
                "product_id": fg_id,
                "warehouse_id": wid,
                "quantity": "10",
                "expiry_date": "2027-12-21",
            },
        )
    ).status_code == 403


async def test_fefo_issue_reservation_and_batch_bom_issue(client):
    admin_h = await auth_headers(client, ADMIN[0], ADMIN[1])
    raw_id, bag_id, _, wid, _ = await _seed_base(client, admin_h)
    thukho_h = await auth_headers(client, THUKHO)
    quanly_h = await auth_headers(client, QUANLY)

    # Nhập 2 lô nguyên liệu HSD khác nhau: 40kg (HSD sớm) + 60kg (HSD muộn)
    l_early = (
        await client.post(
            "/api/v1/inventory/lots/receive",
            headers=thukho_h,
            json={
                "product_id": raw_id,
                "warehouse_id": wid,
                "lot_code": "CAM-SOM",
                "quantity": "40",
                "received_date": "2026-12-21",
                "expiry_date": "2027-02-01",
            },
        )
    ).json()
    l_late = (
        await client.post(
            "/api/v1/inventory/lots/receive",
            headers=thukho_h,
            json={
                "product_id": raw_id,
                "warehouse_id": wid,
                "lot_code": "CAM-MUON",
                "quantity": "60",
                "received_date": "2026-12-21",
                "expiry_date": "2027-06-01",
            },
        )
    ).json()

    # Giữ chỗ 30kg -> lấy từ CAM-SOM (HSD sớm nhất)
    res_r = await client.post(
        "/api/v1/inventory/reserve-fefo",
        headers=thukho_h,
        json={"product_id": raw_id, "quantity": "30", "note": "Giữ chỗ đơn #1"},
    )
    assert res_r.status_code == 200
    assert res_r.json()["allocations"][0]["lot_code"] == "CAM-SOM"

    # Hủy giữ chỗ 10kg trên CAM-SOM -> CAM-SOM còn giữ 20kg, khả dụng 20kg
    rel_r = await client.post(
        f"/api/v1/inventory/lots/{l_early['id']}/release-reservation",
        headers=thukho_h,
        json={"quantity": "10", "note": "Giảm giữ chỗ"},
    )
    assert rel_r.status_code == 200
    assert Decimal(rel_r.json()["reserved_quantity"]) == Decimal("20")
    assert Decimal(rel_r.json()["available_quantity"]) == Decimal("20")

    # Xuất từ phần giữ chỗ 20kg trên CAM-SOM -> CAM-SOM còn 20kg on_hand, 0 reserved
    cons_r = await client.post(
        f"/api/v1/inventory/lots/{l_early['id']}/consume-reserved",
        headers=thukho_h,
        json={"quantity": "20", "note": "Giao hàng từ giữ chỗ"},
    )
    assert cons_r.status_code == 200
    assert Decimal(cons_r.json()["quantity_on_hand"]) == Decimal("20")
    assert Decimal(cons_r.json()["reserved_quantity"]) == Decimal("0")

    # Xuất kho FEFO 35kg -> lấy hết 20kg ở CAM-SOM + 15kg ở CAM-MUON
    iss_r = await client.post(
        "/api/v1/inventory/issue-fefo",
        headers=thukho_h,
        json={"product_id": raw_id, "quantity": "35"},
    )
    assert iss_r.status_code == 200
    allocs = iss_r.json()["allocations"]
    assert [(a["lot_code"], Decimal(a["quantity"])) for a in allocs] == [
        ("CAM-SOM", Decimal("20")),
        ("CAM-MUON", Decimal("15")),
    ]

    # Tồn còn lại là 45kg ở CAM-MUON; xuất 50kg phải báo lỗi 422
    over_r = await client.post(
        "/api/v1/inventory/issue-fefo",
        headers=thukho_h,
        json={"product_id": raw_id, "quantity": "50"},
    )
    assert over_r.status_code == 422

    # Nhập thêm 500 túi PP và tạo Lô sản xuất dùng 30kg cám + 200 túi PP -> xuất BOM theo lô
    assert (
        await client.post(
            "/api/v1/inventory/lots/receive",
            headers=thukho_h,
            json={"product_id": bag_id, "warehouse_id": wid, "quantity": "500", "received_date": "2026-12-21"},
        )
    ).status_code == 201

    f = await client.post(
        "/api/v1/batches/formulas",
        headers=quanly_h,
        json={
            "name": "CT BOM",
            "base_bag_count": 1000,
            "items": [
                {"product_id": raw_id, "quantity": "30"},
                {"product_id": bag_id, "quantity": "200"},
            ],
        },
    )
    b = await client.post(
        "/api/v1/batches",
        headers=quanly_h,
        json={"formula_id": f.json()["id"], "strain_source": "VCD-F1", "bag_count": 1000, "start_date": "2026-12-21"},
    )
    bid = b.json()["id"]
    assert b.json()["materials_issued"] is False

    bom_iss = await client.post(
        f"/api/v1/inventory/issue-batch/{bid}",
        headers=thukho_h,
        json={},
    )
    assert bom_iss.status_code == 200
    assert (await client.get(f"/api/v1/batches/{bid}", headers=quanly_h)).json()["materials_issued"] is True

    # Không cho xuất trùng lần 2 -> 409
    dup_bom = await client.post(
        f"/api/v1/inventory/issue-batch/{bid}",
        headers=thukho_h,
        json={},
    )
    assert dup_bom.status_code == 409

    # Kiểm tra CAM-MUON còn 15kg (45 - 30)
    lots = (await client.get("/api/v1/inventory/lots", headers=thukho_h)).json()
    late_after = next(l for l in lots if l["id"] == l_late["id"])
    assert Decimal(late_after["quantity_on_hand"]) == Decimal("15")

