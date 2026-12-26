from datetime import date, timedelta
from decimal import Decimal
import hashlib
import hmac
import json
from urllib.parse import parse_qs, urlparse

from sqlalchemy import select

from app.core.config import settings
from app.modules.batches.models import ProductionBatch, SubstrateFormula
from app.modules.ecom_catalog.models import EcomProduct, ProductVariant
from app.modules.inventory.models import InventoryLot, StockMovement
from app.modules.payments.models import PaymentTransaction
from app.modules.payments.providers import (
    compute_crc16_ccitt,
    sign_momo_ipn_payload,
    sign_vnpay_params,
)
from app.modules.products.models import Product, ProductCategory
from app.modules.users.models import User
from app.modules.warehouses.models import Warehouse
from tests.conftest import SALES, auth_headers


async def _seed_payment_catalog(session_factory, stock_qty: int = 15) -> dict[str, int]:
    async with session_factory() as s:
        admin_user = await s.scalar(select(User).order_by(User.id.asc()).limit(1))
        wh = Warehouse(code="WH-PAY", name="Kho Thanh Toán", kind="finished_goods", is_active=True)
        cat = ProductCategory(code="PAY-CAT", name="Dược Liệu Thanh Toán", is_active=True)
        fm = SubstrateFormula(name="Giá thể Thanh Toán", base_bag_count=200)
        s.add_all([wh, cat, fm])
        await s.flush()

        batch = ProductionBatch(
            batch_code="VCD-2026-999",
            formula_id=fm.id,
            formula_name=fm.name,
            bag_count=200,
            rejected_bag_count=0,
            status="completed",
            warehouse_id=wh.id,
            start_date=date.today() - timedelta(days=40),
            created_by_id=admin_user.id,
        )
        prod = Product(
            sku="PAY-NAM-50G",
            name="Nấm Vân Chi Đỏ 50g",
            category_id=cat.id,
            unit="hộp",
            product_type="finished_good",
            is_active=True,
        )
        s.add_all([batch, prod])
        await s.flush()

        ep = EcomProduct(
            category_id=cat.id,
            name="Nấm Vân Chi Đỏ 50g Chuẩn GACP",
            slug="pay-nam-van-chi-do-50g",
            is_combo=False,
            is_published=True,
        )
        s.add(ep)
        await s.flush()

        var = ProductVariant(
            ecom_product_id=ep.id,
            product_id=prod.id,
            pack_label="Hộp 50g",
            weight_grams=50,
            retail_price=Decimal("250000.00"),
            is_active=True,
        )
        s.add(var)
        await s.flush()

        lot = InventoryLot(
            lot_code="LOT-PAY-50G",
            product_id=prod.id,
            warehouse_id=wh.id,
            production_batch_id=batch.id,
            initial_quantity=Decimal(stock_qty),
            quantity_on_hand=Decimal(stock_qty),
            reserved_quantity=Decimal("0"),
            received_date=date.today() - timedelta(days=3),
            expiry_date=date.today() + timedelta(days=200),
            created_by_id=admin_user.id,
        )
        s.add(lot)
        await s.commit()
        return {"variant_id": var.id, "lot_id": lot.id, "batch_id": batch.id}


async def _place_order(client, session_id: str, variant_id: int, qty: int, method: str) -> dict:
    hdrs = {"X-Cart-Session": session_id}
    await client.post("/api/v1/ecom/cart/items", headers=hdrs, json={"variant_id": variant_id, "quantity": qty})
    r_res = await client.post("/api/v1/ecom/cart/reserve", headers=hdrs)
    assert r_res.status_code == 201
    r_ord = await client.post(
        "/api/v1/ecom/orders",
        headers=hdrs,
        json={
            "channel": "b2c",
            "customer_name": "Nguyễn Thanh Tùng",
            "customer_phone": "0903111222",
            "shipping_address": "10 Đại lộ Hòa Bình, Cần Thơ",
            "payment_method": method,
            "reservation_token": r_res.json()["reservation_token"],
        },
    )
    assert r_ord.status_code == 201, r_ord.text
    return r_ord.json()


async def test_vietqr_dynamic_qr_and_webhook_secret_and_idempotency(client, session_factory):
    ids = await _seed_payment_catalog(session_factory, stock_qty=10)
    order = await _place_order(client, "vietqr-buyer-1", ids["variant_id"], 2, "vietqr")
    payment = order["payment"]

    # 1. Kiểm tra mã EMVCo VietQR động đúng chuẩn CRC16-CCITT & thông tin chuyển khoản
    qr_payload = payment["qr_payload"]
    assert qr_payload.startswith("000201010212")
    assert "5303704" in qr_payload  # VND
    assert "5406500000" in qr_payload  # 500.000đ
    assert compute_crc16_ccitt(qr_payload[:-4]) == qr_payload[-4:]
    assert "img.vietqr.io" in payment["qr_image_url"]

    # Lúc chưa thanh toán: tồn thực vẫn 10, đang giữ chỗ 2
    async with session_factory() as s:
        lot = await s.get(InventoryLot, ids["lot_id"])
        assert lot.quantity_on_hand == Decimal("10")
        assert lot.reserved_quantity == Decimal("2")

    # 2. Sai secret hoặc thiếu secret -> 401 Unauthorized
    payload = {
        "provider_txn_id": "BANK-REF-10001",
        "amount": "500000.00",
        "content": f"NGUYEN THANH TUNG CK {payment['transfer_content']}",
    }
    r_unauth = await client.post(
        "/api/v1/ecom/payments/webhooks/vietqr",
        headers={"X-Webhook-Secret": "wrong-secret"},
        json=payload,
    )
    assert r_unauth.status_code == 401

    # Chống replay attack: X-Webhook-Timestamp quá hạn (> 5 phút) -> 401
    r_replay = await client.post(
        "/api/v1/ecom/payments/webhooks/vietqr",
        headers={
            "X-Webhook-Secret": settings.vietqr_webhook_secret,
            "X-Webhook-Timestamp": "1700000000",
        },
        json=payload,
    )
    assert r_replay.status_code == 401

    # Chống giả mạo số tài khoản nhận tiền -> 401
    r_wrong_acc = await client.post(
        "/api/v1/ecom/payments/webhooks/vietqr",
        headers={"X-Webhook-Secret": settings.vietqr_webhook_secret},
        json={**payload, "bank_account": "9999999999"},
    )
    assert r_wrong_acc.status_code == 401

    # 3. Chuyển thiếu tiền -> 422 Unprocessable
    r_short = await client.post(
        "/api/v1/ecom/payments/webhooks/vietqr",
        headers={"X-Webhook-Secret": settings.vietqr_webhook_secret},
        json={**payload, "provider_txn_id": "BANK-SHORT-1", "amount": "499000.00"},
    )
    assert r_short.status_code == 422

    # 4. Webhook hợp lệ (xác thực bằng chữ ký HMAC X-Webhook-Signature) -> đổi sang "Đã thanh toán" & trừ tồn
    raw_bytes = json.dumps(payload).encode("utf-8")
    hmac_sig = hmac.new(
        settings.vietqr_webhook_secret.encode("utf-8"), raw_bytes, hashlib.sha256
    ).hexdigest()
    r_ok = await client.post(
        "/api/v1/ecom/payments/webhooks/vietqr",
        content=raw_bytes,
        headers={
            "Content-Type": "application/json",
            "X-Webhook-Signature": f"sha256={hmac_sig}",
        },
    )
    assert r_ok.status_code == 200, r_ok.text
    ack = r_ok.json()
    assert ack["ok"] is True
    assert ack["idempotent"] is False
    assert ack["order_status"] == "paid"
    assert ack["order_status_label"] == "Đã thanh toán"
    assert ack["payment_status"] == "paid"

    # 5. Gắn lại đúng webhook lần 2 & lần 3 (cùng provider_txn_id VÀ khác provider_txn_id trên đơn đã paid) -> Idempotent 100%, không trừ tồn lần 2!
    r_dup1 = await client.post(
        "/api/v1/ecom/payments/webhooks/vietqr",
        headers={"X-Webhook-Secret": settings.vietqr_webhook_secret},
        json=payload,
    )
    assert r_dup1.status_code == 200
    assert r_dup1.json()["idempotent"] is True

    r_dup2 = await client.post(
        "/api/v1/ecom/payments/webhooks/vietqr",
        headers={"Authorization": f"Apikey {settings.vietqr_webhook_secret}"},
        json={**payload, "provider_txn_id": "BANK-REF-10002"},
    )
    assert r_dup2.status_code == 200
    assert r_dup2.json()["idempotent"] is True

    async with session_factory() as s:
        lot_after = await s.get(InventoryLot, ids["lot_id"])
        assert lot_after.quantity_on_hand == Decimal("8")
        assert lot_after.reserved_quantity == Decimal("0")
        out_moves = (
            await s.scalars(
                select(StockMovement).where(
                    StockMovement.reference_id == order["order_code"],
                    StockMovement.movement_type == "OUT",
                )
            )
        ).all()
        assert len(out_moves) == 1

    # API polling trạng thái thanh toán cho Frontend (< 30s)
    poll = await client.get(
        f"/api/v1/ecom/payments/orders/{order['order_code']}",
        headers={"X-Cart-Session": "vietqr-buyer-1"},
    )
    assert poll.status_code == 200
    assert poll.json()["payment_status"] == "paid"
    assert poll.json()["order_status"] == "paid"


async def test_vnpay_payment_url_and_ipn_hmac_sha512_verification(client, session_factory):
    ids = await _seed_payment_catalog(session_factory, stock_qty=10)
    order = await _place_order(client, "vnpay-buyer-1", ids["variant_id"], 3, "vnpay")
    payment_url = order["payment"]["payment_url"]
    assert payment_url.startswith(settings.vnpay_payment_url)

    parsed = urlparse(payment_url)
    qs = {k: v[0] for k, v in parse_qs(parsed.query).items()}
    tx_code = qs["vnp_TxnRef"]
    assert tx_code == order["payment"]["transaction_code"]

    # 1. IPN giả mạo chữ ký -> 401 Unauthorized
    bad_ipn = {
        "vnp_TmnCode": settings.vnpay_tmn_code,
        "vnp_Amount": "75000000",  # 750.000đ * 100
        "vnp_TxnRef": tx_code,
        "vnp_TransactionNo": "VNP14567890",
        "vnp_ResponseCode": "00",
        "vnp_TransactionStatus": "00",
        "vnp_SecureHash": "deadbeef1234",
    }
    r_bad = await client.get("/api/v1/ecom/payments/webhooks/vnpay", params=bad_ipn)
    assert r_bad.status_code == 401

    # 2. IPN ký đúng HMAC-SHA512 -> đơn chuyển "paid" & trừ 3 hộp khỏi tồn kho
    valid_params = {k: v for k, v in bad_ipn.items() if k != "vnp_SecureHash"}
    valid_hash = sign_vnpay_params(valid_params, settings.vnpay_hash_secret)
    r_ok = await client.get(
        "/api/v1/ecom/payments/webhooks/vnpay",
        params={**valid_params, "vnp_SecureHash": valid_hash},
    )
    assert r_ok.status_code == 200, r_ok.text
    assert r_ok.json()["ok"] is True
    assert r_ok.json()["order_status"] == "paid"

    # Gọi lặp IPN VNPay lần 2 -> idempotent
    r_dup = await client.get(
        "/api/v1/ecom/payments/webhooks/vnpay",
        params={**valid_params, "vnp_SecureHash": valid_hash},
    )
    assert r_dup.status_code == 200
    assert r_dup.json()["idempotent"] is True

    async with session_factory() as s:
        lot = await s.get(InventoryLot, ids["lot_id"])
        assert lot.quantity_on_hand == Decimal("7")
        assert lot.reserved_quantity == Decimal("0")


async def test_momo_payment_url_ipn_hmac_sha256_and_cod_lifecycle(client, session_factory):
    ids = await _seed_payment_catalog(session_factory, stock_qty=12)

    # --- Phần A: Khởi tạo đơn COD, sau đó khách đổi sang thanh toán Ví MoMo qua /initiate ---
    order_momo = await _place_order(client, "momo-buyer-1", ids["variant_id"], 2, "cod")
    r_init = await client.post(
        "/api/v1/ecom/payments/initiate",
        headers={"X-Cart-Session": "momo-buyer-1"},
        json={"order_code": order_momo["order_code"], "provider": "momo"},
    )
    assert r_init.status_code == 201
    momo_tx = r_init.json()
    assert momo_tx["payment_url"].startswith(settings.momo_endpoint_url)

    ipn_payload = {
        "partnerCode": settings.momo_partner_code,
        "orderId": momo_tx["transaction_code"],
        "requestId": momo_tx["transaction_code"],
        "amount": 500000,
        "orderInfo": f"Thanh toan don hang {order_momo['order_code']}",
        "orderType": "momo_wallet",
        "transId": 4099887766,
        "resultCode": 0,
        "message": "Thành công.",
        "payType": "qr",
        "responseTime": 1735200000000,
        "extraData": "",
    }
    # Chữ ký sai -> 401
    r_bad = await client.post(
        "/api/v1/ecom/payments/webhooks/momo",
        json={**ipn_payload, "signature": "invalid_hmac"},
    )
    assert r_bad.status_code == 401

    # Chữ ký HMAC-SHA256 hợp lệ -> thành công & trừ 2 hộp (tồn còn 10)
    valid_sig = sign_momo_ipn_payload(
        access_key=settings.momo_access_key,
        amount=ipn_payload["amount"],
        extra_data=ipn_payload["extraData"],
        message=ipn_payload["message"],
        order_id=ipn_payload["orderId"],
        order_info=ipn_payload["orderInfo"],
        order_type=ipn_payload["orderType"],
        partner_code=ipn_payload["partnerCode"],
        pay_type=ipn_payload["payType"],
        request_id=ipn_payload["requestId"],
        response_time=ipn_payload["responseTime"],
        result_code=ipn_payload["resultCode"],
        trans_id=ipn_payload["transId"],
    )
    r_ok = await client.post(
        "/api/v1/ecom/payments/webhooks/momo",
        json={**ipn_payload, "signature": valid_sig},
    )
    assert r_ok.status_code == 200
    assert r_ok.json()["order_status"] == "paid"

    # --- Phần B: Đơn COD chuẩn (Xác nhận -> Giao hàng trừ tồn -> Hoàn tất tự thu tiền COD) ---
    sales_h = await auth_headers(client, SALES)
    order_cod = await _place_order(client, "cod-buyer-1", ids["variant_id"], 4, "cod")
    assert order_cod["payment_method"] == "cod"
    assert order_cod["payment_status"] == "unpaid"

    assert (
        await client.post(f"/api/v1/admin/orders/{order_cod['id']}/confirm", headers=sales_h, json={})
    ).status_code == 200
    assert (
        await client.post(f"/api/v1/admin/orders/{order_cod['id']}/ship", headers=sales_h, json={})
    ).status_code == 200
    r_comp = await client.post(f"/api/v1/admin/orders/{order_cod['id']}/complete", headers=sales_h)
    assert r_comp.status_code == 200
    assert r_comp.json()["status"] == "completed"
    assert r_comp.json()["payment_status"] == "paid"

    async with session_factory() as s:
        lot = await s.get(InventoryLot, ids["lot_id"])
        # 12 ban đầu - 2 (MoMo) - 4 (COD) = 6
        assert lot.quantity_on_hand == Decimal("6")
        assert lot.reserved_quantity == Decimal("0")
        cod_tx = await s.scalar(
            select(PaymentTransaction).where(PaymentTransaction.order_id == order_cod["id"])
        )
        assert cod_tx is not None and cod_tx.status == "succeeded"
