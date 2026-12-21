from decimal import Decimal

from tests.conftest import ADMIN, KTV, SALES, THUKHO, auth_headers


async def _setup_finished_goods(client, admin_h, thukho_h):
    cat = await client.post(
        "/api/v1/product-categories",
        headers=admin_h,
        json={"code": "TP", "name": "Thành phẩm", "description": None, "is_active": True},
    )
    assert cat.status_code == 201
    cid = cat.json()["id"]

    fg = await client.post(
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
    raw = await client.post(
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
    wh = await client.post(
        "/api/v1/warehouses",
        headers=admin_h,
        json={"code": "KHO-TP", "name": "Kho thành phẩm", "kind": "finished_goods_cold", "description": None, "is_active": True},
    )
    wid = wh.json()["id"]
    fg_id = fg.json()["id"]

    # Nhập 2 lô thành phẩm: 10 hộp (HSD sớm) + 20 hộp (HSD muộn)
    l1 = await client.post(
        "/api/v1/inventory/lots/receive",
        headers=thukho_h,
        json={
            "product_id": fg_id,
            "warehouse_id": wid,
            "lot_code": "VCD-2026-001",
            "quantity": "10",
            "received_date": "2026-12-21",
            "expiry_date": "2027-02-01",
        },
    )
    l2 = await client.post(
        "/api/v1/inventory/lots/receive",
        headers=thukho_h,
        json={
            "product_id": fg_id,
            "warehouse_id": wid,
            "lot_code": "VCD-2026-002",
            "quantity": "20",
            "received_date": "2026-12-21",
            "expiry_date": "2027-08-01",
        },
    )
    assert l1.status_code == 201 and l2.status_code == 201
    return fg_id, raw.json()["id"], l1.json()["id"], l2.json()["id"]


async def test_order_lifecycle_reserves_releases_and_ships_fefo(client):
    admin_h = await auth_headers(client, ADMIN[0], ADMIN[1])
    thukho_h = await auth_headers(client, THUKHO)
    sales_h = await auth_headers(client, SALES)
    fg_id, raw_id, l1_id, l2_id = await _setup_finished_goods(client, admin_h, thukho_h)

    # Không cho chọn nguyên liệu vào đơn hàng
    bad_prod = await client.post(
        "/api/v1/orders",
        headers=sales_h,
        json={
            "order_type": "b2c",
            "customer_name": "Nguyễn Văn A",
            "items": [{"product_id": raw_id, "quantity": "2", "unit_price": "50000"}],
        },
    )
    assert bad_prod.status_code == 422

    # Tạo đơn B2C 15 hộp -> mới tạo (chưa giữ chỗ)
    o1 = await client.post(
        "/api/v1/orders",
        headers=sales_h,
        json={
            "order_type": "b2c",
            "customer_name": "Nguyễn Văn A",
            "customer_phone": "0909123456",
            "shipping_address": "Cần Thơ",
            "items": [{"product_id": fg_id, "quantity": "15", "unit_price": "250000"}],
        },
    )
    assert o1.status_code == 201
    o1_data = o1.json()
    assert o1_data["status"] == "pending"
    assert Decimal(o1_data["total_amount"]) == Decimal("3750000.00")

    # Xác nhận đơn -> tự động giữ chỗ FEFO: 10 hộp ở VCD-2026-001 + 5 hộp ở VCD-2026-002
    conf = await client.post(f"/api/v1/orders/{o1_data['id']}/confirm", headers=sales_h, json={})
    assert conf.status_code == 200
    allocs = conf.json()["items"][0]["allocations"]
    assert [(a["lot_code"], Decimal(a["quantity"]), a["status"]) for a in allocs] == [
        ("VCD-2026-001", Decimal("10"), "reserved"),
        ("VCD-2026-002", Decimal("5"), "reserved"),
    ]

    # Hủy đơn sau khi đã xác nhận -> tự động trả giữ chỗ về 0
    canc = await client.post(f"/api/v1/orders/{o1_data['id']}/cancel", headers=sales_h, json={})
    assert canc.status_code == 200
    assert canc.json()["status"] == "cancelled"
    lots = (await client.get("/api/v1/inventory/lots", headers=thukho_h)).json()
    assert all(Decimal(l["reserved_quantity"]) == Decimal("0") for l in lots)

    # Tạo đơn B2B 15 hộp -> Xác nhận -> Giao hàng (OUT) -> Hoàn thành
    o2 = (
        await client.post(
            "/api/v1/orders",
            headers=sales_h,
            json={
                "order_type": "b2b",
                "customer_name": "Nhà thuốc Mekong",
                "items": [{"product_id": fg_id, "quantity": "15", "unit_price": "200000"}],
            },
        )
    ).json()
    assert (await client.post(f"/api/v1/orders/{o2['id']}/confirm", headers=sales_h, json={})).status_code == 200
    ship = await client.post(f"/api/v1/orders/{o2['id']}/ship", headers=sales_h, json={})
    assert ship.status_code == 200
    assert ship.json()["status"] == "shipping"
    assert all(a["status"] == "issued" for a in ship.json()["items"][0]["allocations"])

    comp = await client.post(f"/api/v1/orders/{o2['id']}/complete", headers=sales_h)
    assert comp.status_code == 200
    assert comp.json()["status"] == "completed"

    # Kiểm tra tồn kho thực tế: VCD-2026-001 hết (0), VCD-2026-002 còn 15
    lots_after = (await client.get("/api/v1/inventory/lots?include_empty=true", headers=thukho_h)).json()
    by_id = {l["id"]: l for l in lots_after}
    assert Decimal(by_id[l1_id]["quantity_on_hand"]) == Decimal("0")
    assert Decimal(by_id[l2_id]["quantity_on_hand"]) == Decimal("15")

    # KTV không có quyền ecom -> 403
    ktv_h = await auth_headers(client, KTV)
    assert (await client.get("/api/v1/orders", headers=ktv_h)).status_code == 403
