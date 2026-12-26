from datetime import date, timedelta
from decimal import Decimal
import hashlib
import hmac
import json
from unittest.mock import AsyncMock, patch

import httpx
from sqlalchemy import select

from app.core.config import settings
from app.modules.audit.service import verify_chain
from app.modules.batches.models import ProductionBatch, SubstrateFormula
from app.modules.ecom_catalog.models import EcomProduct, ProductVariant
from app.modules.inventory.models import InventoryLot
from app.modules.orders.models import Order
from app.modules.payments.models import PaymentTransaction
from app.modules.products.models import Product, ProductCategory
from app.modules.users.models import User
from app.modules.warehouses.models import Warehouse
from tests.conftest import KTV, SALES, auth_headers


async def _seed_shipping_fixture(session_factory) -> dict[str, int]:
    async with session_factory() as s:
        admin_user = await s.scalar(select(User).order_by(User.id.asc()).limit(1))
        wh = Warehouse(code="WH-SHIP", name="Kho Vận Chuyển", kind="finished_goods", is_active=True)
        cat = ProductCategory(code="SHIP-CAT", name="Dược Liệu Ship", is_active=True)
        fm = SubstrateFormula(name="Giá thể Ship", base_bag_count=200)
        s.add_all([wh, cat, fm])
        await s.flush()

        batch = ProductionBatch(
            batch_code="VCD-2026-777",
            formula_id=fm.id,
            formula_name=fm.name,
            bag_count=200,
            rejected_bag_count=0,
            status="completed",
            warehouse_id=wh.id,
            start_date=date.today() - timedelta(days=30),
            created_by_id=admin_user.id,
        )
        prod = Product(
            sku="SHIP-NAM-250G",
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
            name="Nấm Vân Chi Đỏ 250g",
            slug="ship-nam-250g",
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
            retail_price=Decimal("990000.00"),
            is_active=True,
        )
        s.add(var)
        await s.flush()

        lot = InventoryLot(
            lot_code="LOT-SHIP-250G",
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
        return {"variant_id": var.id, "lot_id": lot.id}


def _mock_httpx_response(status_code: int, payload: dict) -> httpx.Response:
    req = httpx.Request("POST", "https://mock.3pl.local/api")
    return httpx.Response(status_code=status_code, json=payload, request=req)


def _mock_3pl_client(*, get_mock=None, post_mock=None):
    class _FakeClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return False

        get = get_mock or AsyncMock()
        post = post_mock or AsyncMock()

    return lambda: _FakeClient()


async def test_calculate_shipping_auto_weight_and_mock_ghtk_ghn_live_api(client, session_factory, monkeypatch):
    ids = await _seed_shipping_fixture(session_factory)

    # 1. Chế độ sandbox (chưa cấu hình token): tự tính tổng weight_grams từ danh sách items (3 hộp * 250g = 750g)
    r_sandbox = await client.post(
        "/api/v1/ecom/shipping/calculate",
        json={
            "province": "TP. Hồ Chí Minh",
            "district": "Quận 1",
            "items": [{"variant_id": ids["variant_id"], "quantity": 3}],
        },
    )
    assert r_sandbox.status_code == 200, r_sandbox.text
    body = r_sandbox.json()
    assert body["total_weight_grams"] == 750
    assert len(body["quotes"]) == 3
    providers = {q["provider"] for q in body["quotes"]}
    assert providers == {"ghtk", "ghn", "viettelpost"}
    # Đã sắp xếp tăng dần theo total_fee
    fees = [Decimal(q["total_fee"]) for q in body["quotes"]]
    assert fees == sorted(fees)

    # 2. Mock API thật của GHTK (GET /services/shipment/fee)
    monkeypatch.setattr(settings, "ghtk_api_token", "fake-ghtk-live-token")
    mock_get = AsyncMock(
        return_value=_mock_httpx_response(
            200,
            {"success": True, "fee": {"fee": 31500, "insurance_fee": 5000, "delivery": True}},
        )
    )
    with patch("app.modules.shipping.providers._http_client", _mock_3pl_client(get_mock=mock_get)):
        r_ghtk = await client.post(
            "/api/v1/ecom/shipping/calculate",
            json={
                "province": "Hà Nội",
                "district": "Cầu Giấy",
                "weight_grams": 1200,
                "order_value": "1500000",
                "provider": "ghtk",
            },
        )
    assert r_ghtk.status_code == 200, r_ghtk.text
    q_ghtk = r_ghtk.json()["quotes"][0]
    assert q_ghtk["provider"] == "ghtk"
    assert q_ghtk["mode"] == "live"
    assert Decimal(q_ghtk["fee"]) == Decimal("31500.00")
    assert Decimal(q_ghtk["total_fee"]) == Decimal("36500.00")
    # Xác nhận đã gửi đúng header Token cho GHTK
    assert mock_get.await_args.kwargs["headers"]["Token"] == "fake-ghtk-live-token"

    # 3. Mock API thật của GHN (POST /v2/shipping-order/fee)
    monkeypatch.setattr(settings, "ghn_api_token", "fake-ghn-live-token")
    monkeypatch.setattr(settings, "ghn_shop_id", "998877")
    mock_post = AsyncMock(
        return_value=_mock_httpx_response(
            200,
            {"code": 200, "message": "Success", "data": {"service_fee": 28000, "insurance_fee": 4000, "total": 32000}},
        )
    )
    with patch("app.modules.shipping.providers._http_client", _mock_3pl_client(post_mock=mock_post)):
        r_ghn = await client.post(
            "/api/v1/ecom/shipping/calculate",
            json={
                "province": "TP. Hồ Chí Minh",
                "district": "Quận 3",
                "weight_grams": 800,
                "order_value": "990000",
                "provider": "ghn",
                "ghn_to_district_id": 1444,
                "ghn_to_ward_code": "20308",
            },
        )
    assert r_ghn.status_code == 200, r_ghn.text
    q_ghn = r_ghn.json()["quotes"][0]
    assert q_ghn["provider"] == "ghn"
    assert q_ghn["mode"] == "live"
    assert Decimal(q_ghn["total_fee"]) == Decimal("32000.00")
    assert mock_post.await_args.kwargs["headers"]["Token"] == "fake-ghn-live-token"
    assert mock_post.await_args.kwargs["headers"]["ShopId"] == "998877"


async def test_admin_create_shipment_mock_ghtk_and_realtime_webhook_cod_completion(
    client, session_factory, monkeypatch
):
    ids = await _seed_shipping_fixture(session_factory)
    sales_h = await auth_headers(client, SALES)
    ktv_h = await auth_headers(client, KTV)

    # 1. Khách đặt đơn COD 2 hộp (500g, 1.980.000đ)
    guest_h = {"X-Cart-Session": "ship-cod-buyer"}
    await client.post("/api/v1/ecom/cart/items", headers=guest_h, json={"variant_id": ids["variant_id"], "quantity": 2})
    r_ord = await client.post(
        "/api/v1/ecom/orders",
        headers=guest_h,
        json={
            "channel": "b2c",
            "customer_name": "Lê Quốc Bảo",
            "customer_phone": "0939112233",
            "shipping_address": "45 Đường 30/4, Ninh Kiều, Cần Thơ",
            "payment_method": "cod",
        },
    )
    assert r_ord.status_code == 201
    order_id = r_ord.json()["id"]
    order_code = r_ord.json()["order_code"]

    # Admin xác nhận đơn COD
    assert (await client.post(f"/api/v1/admin/orders/{order_id}/confirm", headers=sales_h, json={})).status_code == 200

    # KTV không có quyền tạo vận đơn -> 403
    assert (
        await client.post(f"/api/v1/admin/orders/{order_id}/create-shipment", headers=ktv_h, json={"provider": "ghtk"})
    ).status_code == 403

    # 2. Mock API tạo vận đơn GHTK thật -> tạo vận đơn 1 chạm, lưu tracking_no & xuất kho trừ 2 hộp
    monkeypatch.setattr(settings, "ghtk_api_token", "live-ghtk-token-create")
    mock_create = AsyncMock(
        return_value=_mock_httpx_response(
            200,
            {
                "success": True,
                "order": {
                    "label": "S888.MCT.20260001",
                    "fee": 22000,
                    "status_id": 2,
                    "estimated_deliver_time": "Chiều 27/12/2026",
                },
            },
        )
    )
    with patch("app.modules.shipping.providers._http_client", _mock_3pl_client(post_mock=mock_create)):
        r_ship = await client.post(
            f"/api/v1/admin/orders/{order_id}/create-shipment",
            headers=sales_h,
            json={"provider": "ghtk", "note": "Hàng dược liệu dễ vỡ"},
        )
    assert r_ship.status_code == 201, r_ship.text
    ship_data = r_ship.json()
    assert ship_data["tracking_no"] == "S888.MCT.20260001"
    assert ship_data["order_status"] == "shipping"
    assert ship_data["mode"] == "live"
    # Xác nhận đã gửi đúng COD pick_money = 1.980.000
    assert mock_create.await_args.kwargs["json"]["order"]["pick_money"] == 1980000

    # Không cho tạo vận đơn lần 2 trên cùng 1 đơn -> 409 Conflict
    r_dup_ship = await client.post(
        f"/api/v1/admin/orders/{order_id}/create-shipment",
        headers=sales_h,
        json={"provider": "ghtk"},
    )
    assert r_dup_ship.status_code == 409

    # Kiểm tra tồn kho đã trừ đúng 2 hộp (20 -> 18, reserved -> 0)
    async with session_factory() as s:
        lot = await s.get(InventoryLot, ids["lot_id"])
        assert lot.quantity_on_hand == Decimal("18")
        assert lot.reserved_quantity == Decimal("0")

    # 3. Webhook GHTK sai chữ ký -> 401 Unauthorized
    wh_payload = {
        "label_id": "S888.MCT.20260001",
        "status_id": 5,
        "status_text": "Đã giao hàng/Chưa đối soát",
        "action_time": "2026-12-27T14:20:00+07:00",
        "location": "Bưu cục Ninh Kiều",
    }
    r_bad_wh = await client.post(
        "/api/v1/ecom/shipping/webhooks/ghtk",
        headers={"X-Webhook-Secret": "wrong-secret"},
        json=wh_payload,
    )
    assert r_bad_wh.status_code == 401

    # 4. Webhook GHTK ký HMAC-SHA256 hợp lệ (status_id=5 -> delivered) -> tự động hoàn tất đơn & chốt đã thu tiền COD
    raw_bytes = json.dumps(wh_payload).encode("utf-8")
    sig = hmac.new(settings.ghtk_webhook_secret.encode("utf-8"), raw_bytes, hashlib.sha256).hexdigest()
    r_ok_wh = await client.post(
        "/api/v1/ecom/shipping/webhooks/ghtk",
        content=raw_bytes,
        headers={"Content-Type": "application/json", "X-Webhook-Signature": f"sha256={sig}"},
    )
    assert r_ok_wh.status_code == 200, r_ok_wh.text
    ack = r_ok_wh.json()
    assert ack["ok"] is True
    assert ack["idempotent"] is False
    assert ack["order_code"] == order_code
    assert ack["shipping_status"] == "delivered"
    assert ack["order_status"] == "completed"
    assert ack["payment_status"] == "paid"

    # Bắn lặp webhook lần 2 -> idempotent=True
    r_dup_wh = await client.post(
        "/api/v1/ecom/shipping/webhooks/ghtk",
        content=raw_bytes,
        headers={"Content-Type": "application/json", "X-Webhook-Signature": f"sha256={sig}"},
    )
    assert r_dup_wh.status_code == 200
    assert r_dup_wh.json()["idempotent"] is True

    # Kiểm tra DB & chuỗi Audit Log SHA-256 toàn vẹn
    async with session_factory() as s:
        ord_db = await s.get(Order, order_id)
        assert ord_db.status == "completed"
        assert ord_db.payment_status == "paid"
        assert len(ord_db.shipping_events) == 2
        cod_tx = await s.scalar(
            select(PaymentTransaction).where(PaymentTransaction.order_id == order_id)
        )
        assert cod_tx is not None and cod_tx.status == "succeeded"
        assert await verify_chain(s) is True


async def test_ghn_create_shipment_and_webhook_realtime_updates(client, session_factory, monkeypatch):
    ids = await _seed_shipping_fixture(session_factory)
    sales_h = await auth_headers(client, SALES)

    # Đơn thanh toán online VietQR trước -> rồi tạo vận đơn GHN (KHÔNG trừ tồn 2 lần!)
    guest_h = {"X-Cart-Session": "ship-ghn-paid-buyer"}
    await client.post("/api/v1/ecom/cart/items", headers=guest_h, json={"variant_id": ids["variant_id"], "quantity": 1})
    r_ord = await client.post(
        "/api/v1/ecom/orders",
        headers=guest_h,
        json={
            "channel": "b2c",
            "customer_name": "Phạm Mỹ Hạnh",
            "customer_phone": "0918223344",
            "shipping_address": "12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh",
            "payment_method": "vietqr",
        },
    )
    order = r_ord.json()
    # Thanh toán VietQR -> trừ 1 hộp (20 -> 19)
    r_pay = await client.post(
        "/api/v1/ecom/payments/webhooks/vietqr",
        headers={"X-Webhook-Secret": settings.vietqr_webhook_secret},
        json={
            "provider_txn_id": "VCB-GHN-001",
            "amount": order["total_amount"],
            "content": order["payment"]["transfer_content"],
        },
    )
    assert r_pay.status_code == 200
    assert r_pay.json()["order_status"] == "paid"

    # Mock tạo vận đơn GHN thật (COD phải là 0 vì đã thanh toán VietQR)
    monkeypatch.setattr(settings, "ghn_api_token", "live-ghn-token-create")
    mock_ghn = AsyncMock(
        return_value=_mock_httpx_response(
            200,
            {
                "code": 200,
                "message": "Success",
                "data": {"order_code": "GHN99887766", "total_fee": 29000, "expected_delivery_time": "2026-12-28T17:00:00Z"},
            },
        )
    )
    with patch("app.modules.shipping.providers._http_client", _mock_3pl_client(post_mock=mock_ghn)):
        r_ship = await client.post(
            f"/api/v1/admin/orders/{order['id']}/create-shipment",
            headers=sales_h,
            json={"provider": "ghn"},
        )
    assert r_ship.status_code == 201, r_ship.text
    assert r_ship.json()["tracking_no"] == "GHN99887766"
    assert mock_ghn.await_args.kwargs["json"]["cod_amount"] == 0

    # Tồn kho vẫn là 19 (không bị trừ trùng lần 2 khi tạo vận đơn!)
    async with session_factory() as s:
        lot = await s.get(InventoryLot, ids["lot_id"])
        assert lot.quantity_on_hand == Decimal("19")
        assert lot.reserved_quantity == Decimal("0")

    # Webhook GHN cập nhật trạng thái trung chuyển -> giao thành công
    r_wh1 = await client.post(
        "/api/v1/ecom/shipping/webhooks/ghn",
        headers={"X-Webhook-Secret": settings.ghn_webhook_secret},
        json={
            "OrderCode": "GHN99887766",
            "Status": "delivering",
            "Description": "Shipper đang giao hàng",
            "Warehouse": "Bưu cục Quận 1",
            "Time": "2026-12-27T09:00:00Z",
        },
    )
    assert r_wh1.status_code == 200
    assert r_wh1.json()["shipping_status"] == "out_for_delivery"
    assert r_wh1.json()["order_status"] == "shipping"

    # Tra cứu hành trình vận đơn (mock live GHN detail)
    mock_track = AsyncMock(
        return_value=_mock_httpx_response(
            200,
            {
                "code": 200,
                "data": {
                    "order_code": "GHN99887766",
                    "status": "delivering",
                    "log": [{"status": "delivering", "updated_date": "2026-12-27T09:00:00Z"}],
                },
            },
        )
    )
    with patch("app.modules.shipping.providers._http_client", _mock_3pl_client(post_mock=mock_track)):
        r_track = await client.get("/api/v1/ecom/shipping/track/GHN99887766")
    assert r_track.status_code == 200
    assert r_track.json()["status"] == "out_for_delivery"
    assert r_track.json()["mode"] == "live"
