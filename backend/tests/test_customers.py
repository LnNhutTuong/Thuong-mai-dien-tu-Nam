from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import select

from app.core.config import settings
from app.modules.batches.models import ProductionBatch, SubstrateFormula
from app.modules.ecom_catalog.models import EcomProduct, ProductVariant
from app.modules.inventory.models import InventoryLot
from app.modules.products.models import Product, ProductCategory
from app.modules.users.models import User
from app.modules.warehouses.models import Warehouse
from tests.conftest import SALES, auth_headers


async def _seed_customer_catalog(session_factory) -> dict[str, int]:
    async with session_factory() as s:
        admin_user = await s.scalar(select(User).order_by(User.id.asc()).limit(1))
        wh = Warehouse(code="WH-CUST", name="Kho Khách Hàng", kind="finished_goods", is_active=True)
        cat = ProductCategory(code="CUST-CAT", name="Dược Liệu", is_active=True)
        fm = SubstrateFormula(name="Giá thể Chuẩn", base_bag_count=100)
        s.add_all([wh, cat, fm])
        await s.flush()

        batch = ProductionBatch(
            batch_code="VCD-2026-511",
            formula_id=fm.id,
            formula_name=fm.name,
            bag_count=100,
            rejected_bag_count=0,
            status="completed",
            warehouse_id=wh.id,
            start_date=date.today() - timedelta(days=30),
            created_by_id=admin_user.id,
        )
        prod = Product(
            sku="CUST-NAM-250G",
            name="Nấm Vân Chi Đỏ 250g",
            category_id=cat.id,
            unit="hộp",
            product_type="finished_good",
            is_active=True,
        )
        s.add_all([batch, prod])
        await s.flush()

        ep = EcomProduct(
            category_id=cat.id,
            name="Nấm Vân Chi Đỏ 250g Cao Cấp",
            slug="cust-nam-250g",
            is_combo=False,
            is_published=True,
        )
        s.add(ep)
        await s.flush()

        var = ProductVariant(
            ecom_product_id=ep.id,
            product_id=prod.id,
            pack_label="Hộp 250g",
            weight_grams=250,
            retail_price=Decimal("1000000.00"),
            is_active=True,
        )
        s.add(var)
        await s.flush()

        lot = InventoryLot(
            lot_code="LOT-CUST-250G",
            product_id=prod.id,
            warehouse_id=wh.id,
            production_batch_id=batch.id,
            initial_quantity=Decimal("20"),
            quantity_on_hand=Decimal("20"),
            reserved_quantity=Decimal("0"),
            received_date=date.today() - timedelta(days=2),
            expiry_date=date.today() + timedelta(days=200),
            created_by_id=admin_user.id,
        )
        s.add(lot)
        await s.commit()
        return {"variant_id": var.id}


async def test_otp_login_jwt_isolation_and_profile_update(client):
    # 1. Yêu cầu OTP cho SĐT Việt Nam
    r_req = await client.post("/api/v1/ecom/auth/otp/request", json={"phone": "0909 888 777"})
    assert r_req.status_code == 200, r_req.text
    otp_data = r_req.json()
    assert otp_data["phone"] == "0909888777"
    assert otp_data["dev_otp"] and len(otp_data["dev_otp"]) == 6

    # Nhập sai OTP -> 401
    r_wrong = await client.post(
        "/api/v1/ecom/auth/otp/verify",
        json={"phone": "0909888777", "otp": "000000" if otp_data["dev_otp"] != "000000" else "999999"},
    )
    assert r_wrong.status_code == 401

    # Nhập đúng OTP -> cấp JWT Customer riêng + tự tạo tài khoản mới
    r_ok = await client.post(
        "/api/v1/ecom/auth/otp/verify",
        json={"phone": "0909888777", "otp": otp_data["dev_otp"], "full_name": "Nguyễn Thị Lan"},
    )
    assert r_ok.status_code == 200, r_ok.text
    auth = r_ok.json()
    assert auth["is_new_customer"] is True
    assert auth["customer"]["full_name"] == "Nguyễn Thị Lan"
    assert auth["customer"]["loyalty_tier"] == "dong"
    cust_h = {"Authorization": f"Bearer {auth['access_token']}"}

    # OTP dùng 1 lần -> gửi lại cùng mã OTP phải bị từ chối (401)
    assert (
        await client.post(
            "/api/v1/ecom/auth/otp/verify",
            json={"phone": "0909888777", "otp": otp_data["dev_otp"]},
        )
    ).status_code == 401

    # 2. Kiểm tra phân tách quyền tuyệt đối Customer JWT <-> Admin JWT
    assert (await client.get("/api/v1/admin/orders", headers=cust_h)).status_code == 401
    sales_h = await auth_headers(client, SALES)
    assert (await client.get("/api/v1/ecom/customer/me", headers=sales_h)).status_code == 401

    # 3. Xem & cập nhật hồ sơ khách hàng
    r_me = await client.get("/api/v1/ecom/customer/me", headers=cust_h)
    assert r_me.status_code == 200
    assert r_me.json()["phone"] == "0909888777"

    r_upd = await client.patch(
        "/api/v1/ecom/customer/me",
        headers=cust_h,
        json={"full_name": "Nguyễn Thị Lan Anh", "email": "lananh@example.com"},
    )
    assert r_upd.status_code == 200
    assert r_upd.json()["full_name"] == "Nguyễn Thị Lan Anh"
    assert r_upd.json()["email"] == "lananh@example.com"


async def test_google_zalo_oauth_and_address_book_crud(client):
    # 1. Đăng nhập Google OAuth lần 1 & lần 2 -> giữ nguyên 1 tài khoản
    r_g1 = await client.post(
        "/api/v1/ecom/auth/oauth/google",
        json={"oauth_sub": "google-sub-12345", "email": "khachgoogle@gmail.com", "full_name": "Trần Minh Quân"},
    )
    assert r_g1.status_code == 200, r_g1.text
    g1 = r_g1.json()
    assert g1["is_new_customer"] is True

    r_g2 = await client.post(
        "/api/v1/ecom/auth/oauth/google",
        json={"oauth_sub": "google-sub-12345", "email": "khachgoogle@gmail.com", "full_name": "Trần Minh Quân"},
    )
    assert r_g2.status_code == 200
    assert r_g2.json()["is_new_customer"] is False
    assert r_g2.json()["customer"]["id"] == g1["customer"]["id"]
    h_google = {"Authorization": f"Bearer {g1['access_token']}"}

    # Đăng nhập Zalo OAuth -> tài khoản riêng
    r_zalo = await client.post(
        "/api/v1/ecom/auth/oauth/zalo",
        json={"oauth_sub": "zalo-uid-99887", "full_name": "Phạm Hoàng Nam", "phone": "0912334455"},
    )
    assert r_zalo.status_code == 200
    h_zalo = {"Authorization": f"Bearer {r_zalo.json()['access_token']}"}

    # 2. CRUD Sổ địa chỉ (địa chỉ đầu tiên tự là mặc định, đặt địa chỉ 2 mặc định -> địa chỉ 1 bỏ mặc định)
    a1 = (
        await client.post(
            "/api/v1/ecom/customer/addresses",
            headers=h_google,
            json={
                "label": "Nhà riêng",
                "recipient_name": "Trần Minh Quân",
                "phone": "0903445566",
                "province": "Thành phố Cần Thơ",
                "ward": "Phường Ninh Kiều",
                "street_address": "12 Đường 30/4",
            },
        )
    )
    assert a1.status_code == 201
    assert a1.json()["is_default"] is True

    a2 = (
        await client.post(
            "/api/v1/ecom/customer/addresses",
            headers=h_google,
            json={
                "label": "Văn phòng",
                "recipient_name": "Trần Minh Quân",
                "phone": "0903445566",
                "province": "Thành phố Hồ Chí Minh",
                "ward": "Phường Bến Nghé",
                "street_address": "88 Đồng Khởi",
                "is_default": True,
            },
        )
    )
    assert a2.status_code == 201
    assert a2.json()["is_default"] is True

    # Khách Zalo không được sửa/xóa địa chỉ của khách Google (404)
    assert (
        await client.delete(f"/api/v1/ecom/customer/addresses/{a2.json()['id']}", headers=h_zalo)
    ).status_code == 404

    # Xóa địa chỉ mặc định a2 -> địa chỉ a1 tự lên làm mặc định lại
    assert (
        await client.delete(f"/api/v1/ecom/customer/addresses/{a2.json()['id']}", headers=h_google)
    ).status_code == 204
    lst = (await client.get("/api/v1/ecom/customer/addresses", headers=h_google)).json()
    assert len(lst) == 1
    assert lst[0]["id"] == a1.json()["id"]
    assert lst[0]["is_default"] is True


async def test_customer_order_history_invoice_pdf_and_loyalty_tier_upgrades(client, session_factory):
    ids = await _seed_customer_catalog(session_factory)
    sales_h = await auth_headers(client, SALES)

    # 1. Khách đăng nhập OTP
    otp_req = (await client.post("/api/v1/ecom/auth/otp/request", json={"phone": "0988111222"})).json()
    login_res = (
        await client.post(
            "/api/v1/ecom/auth/otp/verify",
            json={"phone": "0988111222", "otp": otp_req["dev_otp"], "full_name": "Lê Minh Tâm"},
        )
    ).json()
    cust_token = login_res["access_token"]
    cust_h = {"Authorization": f"Bearer {cust_token}", "X-Cart-Session": "cust-loyalty-sess"}

    # 2. Khách đặt đơn 6 hộp = 6.000.000 đ (COD) -> hoàn tất sẽ được 600 điểm -> tự nâng từ Đồng lên Bạc!
    await client.post("/api/v1/ecom/cart/items", headers=cust_h, json={"variant_id": ids["variant_id"], "quantity": 6})
    r_ord = await client.post(
        "/api/v1/ecom/orders",
        headers=cust_h,
        json={
            "channel": "b2c",
            "customer_name": "Lê Minh Tâm",
            "customer_phone": "0988111222",
            "shipping_address": "10 Hòa Bình, Phường Ninh Kiều, Thành phố Cần Thơ",
            "payment_method": "cod",
        },
    )
    assert r_ord.status_code == 201, r_ord.text
    order = r_ord.json()

    # Lịch sử đơn hàng hiện đúng đơn vừa đặt & tải được hóa đơn PDF chuẩn (%PDF-1.4)
    hist = await client.get("/api/v1/ecom/customer/orders", headers=cust_h)
    assert hist.status_code == 200
    assert len(hist.json()) == 1
    assert hist.json()[0]["order_code"] == order["order_code"]

    pdf_res = await client.get(
        f"/api/v1/ecom/customer/orders/{order['order_code']}/invoice.pdf", headers=cust_h
    )
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"].startswith("application/pdf")
    assert pdf_res.content.startswith(b"%PDF-1.4")
    assert order["order_code"].encode("ascii") in pdf_res.content

    # 3. Admin xác nhận -> giao -> hoàn thành đơn -> tự động cộng 600 điểm & nâng lên Hạng Bạc (>= 500 điểm)
    assert (await client.post(f"/api/v1/admin/orders/{order['id']}/confirm", headers=sales_h, json={})).status_code == 200
    assert (await client.post(f"/api/v1/admin/orders/{order['id']}/ship", headers=sales_h, json={})).status_code == 200
    assert (await client.post(f"/api/v1/admin/orders/{order['id']}/complete", headers=sales_h)).status_code == 200

    loy1 = (await client.get("/api/v1/ecom/customer/loyalty", headers=cust_h)).json()
    assert loy1["summary"]["loyalty_points"] == 600
    assert loy1["summary"]["tier"] == "bac"
    assert loy1["summary"]["discount_percent"] == 3

    # 4. Khách tự nhập tem QR chính hãng (+50 điểm) -> nhập lặp lại cùng serial không được cộng trùng
    qr1 = await client.post(
        "/api/v1/ecom/customer/loyalty/qr-scan",
        headers=cust_h,
        json={"qr_serial": "MCT-QR-0001", "batch_code": "VCD-2026-511"},
    )
    assert qr1.status_code == 200
    assert qr1.json()["awarded"] is True
    assert qr1.json()["loyalty_points"] == 650

    qr_dup = await client.post(
        "/api/v1/ecom/customer/loyalty/qr-scan",
        headers=cust_h,
        json={"qr_serial": "MCT-QR-0001"},
    )
    assert qr_dup.status_code == 200
    assert qr_dup.json()["already_claimed"] is True
    assert qr_dup.json()["loyalty_points"] == 650

    # 5. Webhook sự kiện quét QR từ Dự án 3: sai secret -> 401; đúng secret -> nâng Vàng (>=2000) & Kim cương (>=5000)
    r_bad_wh = await client.post(
        "/api/v1/ecom/loyalty/webhooks/qr-scan",
        headers={"X-Webhook-Secret": "wrong"},
        json={"qr_serial": "TXNG-P3-001", "phone": "0988111222", "points": 1500},
    )
    assert r_bad_wh.status_code == 401

    r_gold = await client.post(
        "/api/v1/ecom/loyalty/webhooks/qr-scan",
        headers={"X-Webhook-Secret": settings.trace_webhook_secret},
        json={"qr_serial": "TXNG-P3-GOLD", "phone": "0988111222", "batch_code": "VCD-2026-511", "points": 1400},
    )
    assert r_gold.status_code == 200
    assert r_gold.json()["loyalty_points"] == 2050
    assert r_gold.json()["loyalty_tier"] == "vang"

    r_diamond = await client.post(
        "/api/v1/ecom/loyalty/webhooks/qr-scan",
        headers={"X-Webhook-Secret": settings.trace_webhook_secret},
        json={"qr_serial": "TXNG-P3-DIAMOND", "phone": "0988111222", "points": 3000},
    )
    assert r_diamond.status_code == 200
    assert r_diamond.json()["loyalty_points"] == 5050
    assert r_diamond.json()["loyalty_tier"] == "kim_cuong"
