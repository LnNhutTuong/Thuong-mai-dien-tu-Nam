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


async def _seed_ecom_order_fixture(session_factory):
    from datetime import date, timedelta
    from sqlalchemy import select
    from app.modules.batches.models import ProductionBatch, SubstrateFormula
    from app.modules.ecom_catalog.models import ComboItem, EcomProduct, ProductVariant
    from app.modules.inventory.models import InventoryLot
    from app.modules.products.models import Product, ProductCategory
    from app.modules.users.models import User
    from app.modules.warehouses.models import Warehouse

    async with session_factory() as s:
        admin_user = await s.scalar(select(User).order_by(User.id.asc()).limit(1))
        wh = Warehouse(code="WH-ORD-P1", name="Kho TMĐT", kind="finished_goods", is_active=True)
        cat = ProductCategory(code="NAM-ORD", name="Nấm Sấy Lạnh", is_active=True)
        fm = SubstrateFormula(name="Công thức Giá thể Chuẩn", base_bag_count=500)
        s.add_all([wh, cat, fm])
        await s.flush()

        batch = ProductionBatch(
            batch_code="VCD-2026-808",
            formula_id=fm.id,
            formula_name=fm.name,
            bag_count=500,
            rejected_bag_count=0,
            status="completed",
            warehouse_id=wh.id,
            start_date=date.today() - timedelta(days=50),
            created_by_id=admin_user.id,
        )
        p_100 = Product(
            sku="ORD-NAM-100G",
            name="Nấm Vân Chi Đỏ 100g",
            category_id=cat.id,
            unit="hộp",
            product_type="finished_good",
            is_active=True,
        )
        p_tea = Product(
            sku="ORD-TRA-30T",
            name="Trà Vân Chi Đỏ 30 túi",
            category_id=cat.id,
            unit="hộp",
            product_type="finished_good",
            is_active=True,
        )
        s.add_all([batch, p_100, p_tea])
        await s.flush()

        ep_100 = EcomProduct(
            category_id=cat.id,
            name="Nấm Vân Chi Đỏ Sấy Lạnh",
            slug="ord-nam-van-chi-do",
            is_combo=False,
            default_batch_code="VCD-2026-808",
            is_published=True,
        )
        ep_tea = EcomProduct(
            category_id=cat.id,
            name="Trà Túi Lọc Vân Chi Đỏ",
            slug="ord-tra-van-chi-do",
            is_combo=False,
            is_published=True,
        )
        ep_combo = EcomProduct(
            category_id=cat.id,
            name="Combo Nấm + Trà Sức Khỏe",
            slug="ord-combo-nam-tra",
            is_combo=True,
            is_published=True,
        )
        s.add_all([ep_100, ep_tea, ep_combo])
        await s.flush()

        v_100 = ProductVariant(
            ecom_product_id=ep_100.id,
            product_id=p_100.id,
            pack_label="Hộp 100g",
            weight_grams=100,
            retail_price=Decimal("450000.00"),
            is_active=True,
        )
        v_tea = ProductVariant(
            ecom_product_id=ep_tea.id,
            product_id=p_tea.id,
            pack_label="Hộp 30 túi",
            weight_grams=90,
            retail_price=Decimal("180000.00"),
            is_active=True,
        )
        v_combo = ProductVariant(
            ecom_product_id=ep_combo.id,
            product_id=p_100.id,
            pack_label="Combo 1 Nấm + 1 Trà",
            weight_grams=190,
            retail_price=Decimal("580000.00"),
            is_active=True,
        )
        s.add_all([v_100, v_tea, v_combo])
        await s.flush()

        s.add_all(
            [
                ComboItem(combo_product_id=ep_combo.id, component_variant_id=v_100.id, quantity=1),
                ComboItem(combo_product_id=ep_combo.id, component_variant_id=v_tea.id, quantity=1),
            ]
        )

        today = date.today()
        lot_100 = InventoryLot(
            lot_code="LOT-ORD-100G",
            product_id=p_100.id,
            warehouse_id=wh.id,
            production_batch_id=batch.id,
            initial_quantity=Decimal("20"),
            quantity_on_hand=Decimal("20"),
            reserved_quantity=Decimal("0"),
            received_date=today - timedelta(days=5),
            expiry_date=today + timedelta(days=180),
            created_by_id=admin_user.id,
        )
        lot_tea = InventoryLot(
            lot_code="LOT-ORD-TRA",
            product_id=p_tea.id,
            warehouse_id=wh.id,
            production_batch_id=batch.id,
            initial_quantity=Decimal("20"),
            quantity_on_hand=Decimal("20"),
            reserved_quantity=Decimal("0"),
            received_date=today - timedelta(days=5),
            expiry_date=today + timedelta(days=150),
            created_by_id=admin_user.id,
        )
        s.add_all([lot_100, lot_tea])
        await s.commit()
        return {
            "batch_id": batch.id,
            "v_100": v_100.id,
            "v_tea": v_tea.id,
            "v_combo": v_combo.id,
            "lot_100": lot_100.id,
            "lot_tea": lot_tea.id,
        }


async def test_ecom_create_order_from_reserved_cart_attaches_fefo_batch_and_combo(client, session_factory):
    ids = await _seed_ecom_order_fixture(session_factory)
    guest_h = {"X-Cart-Session": "ecom-order-guest-01"}

    # Thêm 3 món vào giỏ: 1 Hộp Nấm 100g + 1 Combo (1 Nấm + 1 Trà) + 2 Hộp Trà (món thứ 3 không tích mua)
    await client.post("/api/v1/ecom/cart/items", headers=guest_h, json={"variant_id": ids["v_100"], "quantity": 1})
    await client.post("/api/v1/ecom/cart/items", headers=guest_h, json={"variant_id": ids["v_combo"], "quantity": 1})
    r_cart = await client.post("/api/v1/ecom/cart/items", headers=guest_h, json={"variant_id": ids["v_tea"], "quantity": 2})
    cart_items = r_cart.json()["items"]
    selected_ids = [it["id"] for it in cart_items if it["variant_id"] in (ids["v_100"], ids["v_combo"])]

    # Giữ chỗ 15 phút cho 2 món đã chọn
    r_res = await client.post("/api/v1/ecom/cart/reserve", headers=guest_h, json={"item_ids": selected_ids})
    assert r_res.status_code == 201
    token = r_res.json()["reservation_token"]

    # Token giả/hết hạn -> 409 Conflict
    r_bad = await client.post(
        "/api/v1/ecom/orders",
        headers=guest_h,
        json={
            "channel": "b2c",
            "customer_name": "Trần Thị Minh",
            "customer_phone": "0912345678",
            "shipping_address": "123 Nguyễn Văn Cừ, Ninh Kiều, Cần Thơ",
            "payment_method": "vietqr",
            "reservation_token": "expired-token-xyz",
        },
    )
    assert r_bad.status_code == 409

    # Đặt hàng thật từ phiên giữ chỗ hợp lệ
    r_ord = await client.post(
        "/api/v1/ecom/orders",
        headers=guest_h,
        json={
            "channel": "b2c",
            "customer_name": "Trần Thị Minh",
            "customer_phone": "0912345678",
            "customer_email": "minh@example.com",
            "shipping_address": "123 Nguyễn Văn Cừ, Ninh Kiều, Cần Thơ",
            "payment_method": "vietqr",
            "shipping_fee": "30000",
            "discount_amount": "50000",
            "reservation_token": token,
            "item_ids": selected_ids,
        },
    )
    assert r_ord.status_code == 201, r_ord.text
    order = r_ord.json()
    assert order["channel"] == "b2c"
    assert order["source"] == "storefront"
    assert order["status"] == "pending"
    assert order["payment_method"] == "vietqr"
    assert order["payment_status"] == "unpaid"
    # subtotal = 450.000 + 580.000 = 1.030.000; total = 1.030.000 + 30.000 - 50.000 = 1.010.000
    assert Decimal(order["subtotal_amount"]) == Decimal("1030000.00")
    assert Decimal(order["total_amount"]) == Decimal("1010000.00")
    assert len(order["items"]) == 2
    assert all(it["batch_id"] == ids["batch_id"] for it in order["items"])
    assert order["payment"] is not None
    assert order["payment"]["provider"] == "vietqr"
    assert order["payment"]["qr_payload"].startswith("000201010212")

    # Món không tích chọn (2 Hộp Trà) vẫn còn nguyên trong giỏ hàng
    cart_after = (await client.get("/api/v1/ecom/cart", headers=guest_h)).json()
    assert len(cart_after["items"]) == 1
    assert cart_after["items"][0]["variant_id"] == ids["v_tea"]
    assert cart_after["items"][0]["quantity"] == 2

    # Khách khác không có cùng X-Cart-Session không được xem trộm đơn (403)
    assert (
        await client.get(
            f"/api/v1/ecom/orders/{order['order_code']}",
            headers={"X-Cart-Session": "other-stranger"},
        )
    ).status_code == 403
    assert (
        await client.get(f"/api/v1/ecom/orders/{order['order_code']}", headers=guest_h)
    ).status_code == 200


async def test_admin_orders_filter_confirm_cancel_restores_stock_and_writes_audit(client, session_factory):
    from app.core.config import settings
    from app.modules.audit.service import verify_chain
    from app.modules.inventory.models import InventoryLot

    ids = await _seed_ecom_order_fixture(session_factory)
    sales_h = await auth_headers(client, SALES)

    # 1. Tạo đơn B2B thanh toán VietQR -> thanh toán thành công (trừ tồn kho thật từ 20 xuống 18)
    b2b_h = {"X-Cart-Session": "b2b-pharmacy-session"}
    await client.post("/api/v1/ecom/cart/items", headers=b2b_h, json={"variant_id": ids["v_100"], "quantity": 2})
    ord_res = await client.post(
        "/api/v1/ecom/orders",
        headers=b2b_h,
        json={
            "channel": "b2b",
            "customer_name": "Nhà Thuốc Tây Đô",
            "customer_phone": "0988777666",
            "shipping_address": "88 Hòa Bình, Cần Thơ",
            "payment_method": "vietqr",
        },
    )
    assert ord_res.status_code == 201
    ord_data = ord_res.json()

    wh_res = await client.post(
        "/api/v1/ecom/payments/webhooks/vietqr",
        headers={"X-Webhook-Secret": settings.vietqr_webhook_secret},
        json={
            "provider_txn_id": "VCB-TXN-9001",
            "amount": ord_data["total_amount"],
            "content": f"MCT {ord_data['order_code']}",
        },
    )
    assert wh_res.status_code == 200
    assert wh_res.json()["order_status"] == "paid"

    async with session_factory() as s:
        lot = await s.get(InventoryLot, ids["lot_100"])
        assert lot.quantity_on_hand == Decimal("18")
        assert lot.reserved_quantity == Decimal("0")

    # 2. Admin lọc đơn B2B đã thanh toán, xem chi tiết, xác nhận rồi hủy đơn -> hoàn tồn kho về 20 + hoàn trạng thái refunded
    filtered = await client.get(
        "/api/v1/admin/orders?channel=b2b&payment_status=paid&search=Tây%20Đô",
        headers=sales_h,
    )
    assert filtered.status_code == 200
    assert len(filtered.json()) == 1
    assert filtered.json()[0]["id"] == ord_data["id"]

    detail = await client.get(f"/api/v1/admin/orders/{ord_data['id']}", headers=sales_h)
    assert detail.status_code == 200

    conf = await client.post(f"/api/v1/admin/orders/{ord_data['id']}/confirm", headers=sales_h, json={})
    assert conf.status_code == 200
    assert conf.json()["status"] == "confirmed"

    canc = await client.post(
        f"/api/v1/admin/orders/{ord_data['id']}/cancel",
        headers=sales_h,
        json={"note": "Đại lý xin đổi quy cách"},
    )
    assert canc.status_code == 200
    assert canc.json()["status"] == "cancelled"
    assert canc.json()["payment_status"] == "refunded"

    async with session_factory() as s:
        lot_after = await s.get(InventoryLot, ids["lot_100"])
        assert lot_after.quantity_on_hand == Decimal("20")
        assert lot_after.reserved_quantity == Decimal("0")
        assert await verify_chain(s) is True
