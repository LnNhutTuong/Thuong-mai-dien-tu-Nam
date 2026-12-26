from datetime import UTC, datetime
from decimal import Decimal, InvalidOperation
import hashlib
import hmac
import re
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    UnauthorizedError,
    UnprocessableError,
)
from app.modules.cart.service import CartOwner
from app.modules.orders.models import ORDER_STATUS_LABELS, Order
from app.modules.orders.service import mark_order_paid_in_tx
from app.modules.payments.models import PaymentTransaction
from app.modules.payments.providers import (
    build_provider_initiation,
    normalize_transfer_content,
    sign_momo_ipn_payload,
    verify_vnpay_signature,
)
from app.modules.payments.schemas import (
    MomoIpnIn,
    PaymentInitiateIn,
    PaymentOrderStatusOut,
    PaymentTransactionOut,
    PaymentWebhookAckOut,
    VietQRWebhookIn,
)

_ORD_DASHED_RE = re.compile(r"\b(ORD-\d{8}-\d{3,})\b", re.IGNORECASE)
_ORD_COMPACT_RE = re.compile(r"\bORD(\d{8})(\d{3,})\b", re.IGNORECASE)


def _tx_out(tx: PaymentTransaction, order_code: str) -> PaymentTransactionOut:
    is_vietqr = tx.provider == "vietqr"
    return PaymentTransactionOut(
        id=tx.id,
        order_id=tx.order_id,
        order_code=order_code,
        transaction_code=tx.transaction_code,
        provider=tx.provider,
        provider_txn_id=tx.provider_txn_id,
        amount=tx.amount,
        currency=tx.currency,
        status=tx.status,
        transfer_content=tx.transfer_content,
        qr_payload=tx.qr_payload,
        qr_image_url=tx.qr_image_url,
        payment_url=tx.payment_url,
        bank_code=settings.vietqr_bank_code if is_vietqr else None,
        account_no=settings.vietqr_account_no if is_vietqr else None,
        account_name=settings.vietqr_account_name if is_vietqr else None,
        paid_at=tx.paid_at,
        created_at=tx.created_at,
    )


def _assert_order_owner(order: Order, owner: CartOwner) -> None:
    if order.customer_id is not None:
        if owner.customer_id != order.customer_id:
            raise ForbiddenError("Bạn không có quyền thao tác thanh toán trên đơn hàng này")
    elif order.session_id is not None:
        if owner.session_id != order.session_id:
            raise ForbiddenError("Phiên giỏ hàng không khớp với đơn hàng này")


def extract_order_code_from_content(content: str, explicit_order_code: str | None = None) -> str | None:
    if explicit_order_code and explicit_order_code.strip():
        return explicit_order_code.strip().upper()
    m_dash = _ORD_DASHED_RE.search(content)
    if m_dash:
        return m_dash.group(1).upper()
    m_compact = _ORD_COMPACT_RE.search(content)
    if m_compact:
        return f"ORD-{m_compact.group(1)}-{m_compact.group(2)}"
    return None


def verify_vietqr_webhook_auth(
    *,
    raw_body: bytes,
    webhook_secret_header: str | None,
    authorization_header: str | None,
    signature_header: str | None,
    timestamp_header: str | None = None,
) -> None:
    expected = settings.vietqr_webhook_secret
    # Chống replay attack nếu đối tác gửi kèm header X-Webhook-Timestamp (chênh lệch tối đa 5 phút)
    if timestamp_header and timestamp_header.strip():
        try:
            ts_val = int(timestamp_header.strip())
        except ValueError as exc:
            raise UnauthorizedError("Header X-Webhook-Timestamp không hợp lệ") from exc
        now_ts = int(datetime.now(UTC).timestamp())
        if abs(now_ts - ts_val) > 300:
            raise UnauthorizedError("Webhook VietQR đã quá hạn cho phép (replay protection)")

    if webhook_secret_header and hmac.compare_digest(webhook_secret_header.strip(), expected):
        return

    if authorization_header:
        parts = authorization_header.strip().split(None, 1)
        if len(parts) == 2 and parts[0].lower() in ("apikey", "bearer"):
            if hmac.compare_digest(parts[1].strip(), expected):
                return

    if signature_header:
        sig = signature_header.strip().lower()
        if sig.startswith("sha256="):
            sig = sig[7:]
        computed = hmac.new(expected.encode("utf-8"), raw_body, hashlib.sha256).hexdigest().lower()
        if hmac.compare_digest(sig, computed):
            return

    raise UnauthorizedError("Xác thực secret/chữ ký Webhook VietQR không hợp lệ")


# ---------------- Khởi tạo & Tra cứu Thanh toán ----------------
async def initiate_payment(
    db: AsyncSession,
    owner: CartOwner,
    body: PaymentInitiateIn,
    client_ip: str | None,
) -> PaymentTransactionOut:
    order = await db.scalar(
        select(Order).where(Order.order_code == body.order_code.strip()).with_for_update()
    )
    if not order:
        raise NotFoundError("Không tìm thấy đơn hàng")
    _assert_order_owner(order, owner)

    if order.status == "cancelled":
        raise ConflictError("Đơn hàng đã bị hủy, không thể tạo giao dịch thanh toán")
    if order.payment_status == "paid":
        raise ConflictError("Đơn hàng này đã được thanh toán")

    now = datetime.now(UTC)
    tx_code = f"PAY-{now:%Y%m%d%H%M%S}-{uuid.uuid4().hex[:8].upper()}"
    init_data = build_provider_initiation(
        provider=body.provider,
        transaction_code=tx_code,
        order_code=order.order_code,
        amount=order.total_amount,
        client_ip=client_ip,
        return_url=body.return_url,
    )

    order.payment_method = body.provider
    tx = PaymentTransaction(
        order_id=order.id,
        transaction_code=tx_code,
        provider=body.provider,
        amount=order.total_amount,
        currency="VND",
        status="pending",
        transfer_content=init_data.transfer_content,
        qr_payload=init_data.qr_payload,
        qr_image_url=init_data.qr_image_url,
        payment_url=init_data.payment_url,
    )
    db.add(tx)
    await db.commit()
    await db.refresh(tx)
    return _tx_out(tx, order.order_code)


async def get_order_payment_status(
    db: AsyncSession, order_code: str, owner: CartOwner
) -> PaymentOrderStatusOut:
    order = await db.scalar(select(Order).where(Order.order_code == order_code.strip()))
    if not order:
        raise NotFoundError("Không tìm thấy đơn hàng")
    _assert_order_owner(order, owner)

    txs = (
        await db.scalars(
            select(PaymentTransaction)
            .where(PaymentTransaction.order_id == order.id)
            .order_by(PaymentTransaction.id.desc())
        )
    ).all()
    return PaymentOrderStatusOut(
        order_id=order.id,
        order_code=order.order_code,
        order_status=order.status,
        order_status_label=ORDER_STATUS_LABELS.get(order.status, order.status),
        payment_method=order.payment_method,
        payment_status=order.payment_status,
        paid_at=order.paid_at,
        total_amount=order.total_amount,
        transactions=[_tx_out(tx, order.order_code) for tx in txs],
    )


# ---------------- T08.5: Webhook VietQR biến động số dư (Idempotent, < 30s) ----------------
async def handle_vietqr_webhook(
    db: AsyncSession,
    body: VietQRWebhookIn,
    ip: str | None = None,
) -> PaymentWebhookAckOut:
    ref_id = body.provider_txn_id.strip()

    # 1. Kiểm tra idempotency theo provider_txn_id đã quyết toán trước đó
    existing_tx = await db.scalar(
        select(PaymentTransaction).where(
            PaymentTransaction.provider == "vietqr",
            PaymentTransaction.provider_txn_id == ref_id,
        )
    )
    if existing_tx and existing_tx.status == "succeeded":
        order = await db.get(Order, existing_tx.order_id)
        if not order:
            raise NotFoundError("Không tìm thấy đơn hàng của giao dịch")
        return PaymentWebhookAckOut(
            ok=True,
            idempotent=True,
            provider="vietqr",
            order_code=order.order_code,
            order_status=order.status,
            order_status_label=ORDER_STATUS_LABELS.get(order.status, order.status),
            payment_status=order.payment_status,
            transaction_code=existing_tx.transaction_code,
            message="Duplicate webhook ignored (idempotent)",
        )

    # 2. Dò mã đơn hàng từ nội dung chuyển khoản
    extracted_code = extract_order_code_from_content(body.content, body.order_code)
    order: Order | None = None
    if extracted_code:
        order = await db.scalar(
            select(Order).where(Order.order_code == extracted_code).with_for_update()
        )
    if order is None:
        # Dự phòng: tra theo transfer_content đã lưu trong payment_transactions
        matched_tx = await db.scalar(
            select(PaymentTransaction)
            .where(
                PaymentTransaction.provider == "vietqr",
                PaymentTransaction.transfer_content == body.content.strip().upper(),
            )
            .order_by(PaymentTransaction.id.desc())
            .limit(1)
        )
        if matched_tx:
            order = await db.scalar(
                select(Order).where(Order.id == matched_tx.order_id).with_for_update()
            )

    if order is None:
        raise NotFoundError("Không tìm thấy đơn hàng khớp nội dung chuyển khoản VietQR")

    # Nếu đơn đã thanh toán từ giao dịch khác -> trả idempotent, tuyệt đối không trừ tồn lần 2
    if order.payment_status == "paid":
        latest = await db.scalar(
            select(PaymentTransaction)
            .where(PaymentTransaction.order_id == order.id)
            .order_by(PaymentTransaction.id.desc())
            .limit(1)
        )
        return PaymentWebhookAckOut(
            ok=True,
            idempotent=True,
            provider="vietqr",
            order_code=order.order_code,
            order_status=order.status,
            order_status_label=ORDER_STATUS_LABELS.get(order.status, order.status),
            payment_status=order.payment_status,
            transaction_code=latest.transaction_code if latest else order.order_code,
            message="Order already paid (idempotent)",
        )

    if order.status == "cancelled":
        raise ConflictError("Đơn hàng đã bị hủy, không thể tự động ghi nhận thanh toán")

    if body.bank_account and body.bank_account.strip() != settings.vietqr_account_no.strip():
        raise UnauthorizedError("Số tài khoản nhận tiền không khớp tài khoản thụ hưởng của cửa hàng")

    if body.amount < order.total_amount:
        raise UnprocessableError(
            f"Số tiền chuyển khoản ({body.amount}) nhỏ hơn tổng tiền đơn hàng ({order.total_amount})"
        )

    now = datetime.now(UTC)
    pending_tx = existing_tx or await db.scalar(
        select(PaymentTransaction)
        .where(
            PaymentTransaction.order_id == order.id,
            PaymentTransaction.provider == "vietqr",
            PaymentTransaction.status == "pending",
        )
        .order_by(PaymentTransaction.id.desc())
        .limit(1)
    )

    raw_payload = body.model_dump(mode="json")
    if pending_tx:
        pending_tx.provider_txn_id = ref_id
        pending_tx.amount = body.amount
        pending_tx.status = "succeeded"
        pending_tx.raw_callback = raw_payload
        pending_tx.paid_at = now
        tx = pending_tx
    else:
        tx = PaymentTransaction(
            order_id=order.id,
            transaction_code=f"PAY-{now:%Y%m%d%H%M%S}-{uuid.uuid4().hex[:8].upper()}",
            provider="vietqr",
            provider_txn_id=ref_id,
            amount=body.amount,
            currency="VND",
            status="succeeded",
            transfer_content=normalize_transfer_content(order.order_code),
            raw_callback=raw_payload,
            paid_at=now,
        )
        db.add(tx)

    order.payment_method = "vietqr"
    await mark_order_paid_in_tx(
        db, order, now, provider="vietqr", provider_txn_id=ref_id, ip=ip
    )
    await db.commit()

    return PaymentWebhookAckOut(
        ok=True,
        idempotent=False,
        provider="vietqr",
        order_code=order.order_code,
        order_status=order.status,
        order_status_label=ORDER_STATUS_LABELS.get(order.status, order.status),
        payment_status=order.payment_status,
        transaction_code=tx.transaction_code,
    )


# ---------------- T08.6: IPN Callback VNPay (HMAC-SHA512) & MoMo (HMAC-SHA256) ----------------
async def handle_vnpay_ipn(
    db: AsyncSession,
    params: dict[str, str],
    ip: str | None = None,
) -> PaymentWebhookAckOut:
    if not verify_vnpay_signature(params):
        raise UnauthorizedError("Chữ ký HMAC-SHA512 của VNPay IPN không hợp lệ")

    tmn_code = (params.get("vnp_TmnCode") or "").strip()
    if tmn_code and not hmac.compare_digest(tmn_code, settings.vnpay_tmn_code):
        raise UnauthorizedError("Mã định danh vnp_TmnCode không khớp cấu hình cửa hàng")

    txn_ref = (params.get("vnp_TxnRef") or "").strip()
    if not txn_ref:
        raise UnprocessableError("Thiếu mã tham chiếu giao dịch vnp_TxnRef")

    tx = await db.scalar(
        select(PaymentTransaction).where(
            PaymentTransaction.transaction_code == txn_ref,
            PaymentTransaction.provider == "vnpay",
        )
    )
    if not tx:
        raise NotFoundError("Không tìm thấy giao dịch VNPay tương ứng")

    order = await db.scalar(select(Order).where(Order.id == tx.order_id).with_for_update())
    if not order:
        raise NotFoundError("Không tìm thấy đơn hàng")

    if tx.status == "succeeded" or order.payment_status == "paid":
        return PaymentWebhookAckOut(
            ok=True,
            idempotent=True,
            provider="vnpay",
            order_code=order.order_code,
            order_status=order.status,
            order_status_label=ORDER_STATUS_LABELS.get(order.status, order.status),
            payment_status=order.payment_status,
            transaction_code=tx.transaction_code,
            rsp_code="00",
            message="Order already confirmed",
        )

    try:
        paid_amount = (Decimal(str(params.get("vnp_Amount", "0"))) / Decimal("100")).quantize(
            Decimal("0.01")
        )
    except (InvalidOperation, ValueError) as exc:
        raise UnprocessableError("Giá trị vnp_Amount không hợp lệ") from exc

    if paid_amount != order.total_amount:
        raise UnprocessableError(
            f"Số tiền VNPay ({paid_amount}) không khớp tổng tiền đơn hàng ({order.total_amount})"
        )

    resp_code = (params.get("vnp_ResponseCode") or "").strip()
    tx_status = (params.get("vnp_TransactionStatus") or "00").strip()
    provider_txn_id = (params.get("vnp_TransactionNo") or "").strip() or None
    now = datetime.now(UTC)

    tx.raw_callback = dict(params)
    if provider_txn_id:
        tx.provider_txn_id = provider_txn_id

    if resp_code == "00" and tx_status == "00":
        if order.status == "cancelled":
            raise ConflictError("Đơn hàng đã bị hủy, không thể xác nhận thanh toán VNPay")
        tx.status = "succeeded"
        tx.paid_at = now
        order.payment_method = "vnpay"
        await mark_order_paid_in_tx(
            db, order, now, provider="vnpay", provider_txn_id=provider_txn_id, ip=ip
        )
        await db.commit()
        return PaymentWebhookAckOut(
            ok=True,
            idempotent=False,
            provider="vnpay",
            order_code=order.order_code,
            order_status=order.status,
            order_status_label=ORDER_STATUS_LABELS.get(order.status, order.status),
            payment_status=order.payment_status,
            transaction_code=tx.transaction_code,
            rsp_code="00",
            message="Confirm Success",
        )

    tx.status = "failed"
    if order.payment_status == "unpaid":
        order.payment_status = "failed"
    await db.commit()
    return PaymentWebhookAckOut(
        ok=False,
        idempotent=False,
        provider="vnpay",
        order_code=order.order_code,
        order_status=order.status,
        order_status_label=ORDER_STATUS_LABELS.get(order.status, order.status),
        payment_status=order.payment_status,
        transaction_code=tx.transaction_code,
        rsp_code=resp_code or "99",
        message="Payment Failed",
    )


async def handle_momo_ipn(
    db: AsyncSession,
    body: MomoIpnIn,
    ip: str | None = None,
) -> PaymentWebhookAckOut:
    if not hmac.compare_digest(body.partnerCode.strip(), settings.momo_partner_code):
        raise UnauthorizedError("Mã đối tác MoMo partnerCode không khớp cấu hình cửa hàng")

    expected_sig = sign_momo_ipn_payload(
        access_key=settings.momo_access_key,
        amount=body.amount,
        extra_data=body.extraData,
        message=body.message,
        order_id=body.orderId,
        order_info=body.orderInfo,
        order_type=body.orderType,
        partner_code=body.partnerCode,
        pay_type=body.payType,
        request_id=body.requestId,
        response_time=body.responseTime,
        result_code=body.resultCode,
        trans_id=body.transId,
    )
    if not hmac.compare_digest(body.signature.strip().lower(), expected_sig.lower()):
        raise UnauthorizedError("Chữ ký HMAC-SHA256 của MoMo IPN không hợp lệ")

    tx = await db.scalar(
        select(PaymentTransaction).where(
            PaymentTransaction.transaction_code == body.orderId.strip(),
            PaymentTransaction.provider == "momo",
        )
    )
    if not tx:
        raise NotFoundError("Không tìm thấy giao dịch MoMo tương ứng")

    order = await db.scalar(select(Order).where(Order.id == tx.order_id).with_for_update())
    if not order:
        raise NotFoundError("Không tìm thấy đơn hàng")

    if tx.status == "succeeded" or order.payment_status == "paid":
        return PaymentWebhookAckOut(
            ok=True,
            idempotent=True,
            provider="momo",
            order_code=order.order_code,
            order_status=order.status,
            order_status_label=ORDER_STATUS_LABELS.get(order.status, order.status),
            payment_status=order.payment_status,
            transaction_code=tx.transaction_code,
            message="Order already confirmed",
        )

    paid_amount = Decimal(str(body.amount)).quantize(Decimal("0.01"))
    if paid_amount != order.total_amount:
        raise UnprocessableError(
            f"Số tiền MoMo ({paid_amount}) không khớp tổng tiền đơn hàng ({order.total_amount})"
        )

    now = datetime.now(UTC)
    provider_txn_id = str(body.transId).strip() or None
    tx.raw_callback = body.model_dump(mode="json")
    if provider_txn_id:
        tx.provider_txn_id = provider_txn_id

    if body.resultCode == 0:
        if order.status == "cancelled":
            raise ConflictError("Đơn hàng đã bị hủy, không thể xác nhận thanh toán MoMo")
        tx.status = "succeeded"
        tx.paid_at = now
        order.payment_method = "momo"
        await mark_order_paid_in_tx(
            db, order, now, provider="momo", provider_txn_id=provider_txn_id, ip=ip
        )
        await db.commit()
        return PaymentWebhookAckOut(
            ok=True,
            idempotent=False,
            provider="momo",
            order_code=order.order_code,
            order_status=order.status,
            order_status_label=ORDER_STATUS_LABELS.get(order.status, order.status),
            payment_status=order.payment_status,
            transaction_code=tx.transaction_code,
        )

    tx.status = "failed"
    if order.payment_status == "unpaid":
        order.payment_status = "failed"
    await db.commit()
    return PaymentWebhookAckOut(
        ok=False,
        idempotent=False,
        provider="momo",
        order_code=order.order_code,
        order_status=order.status,
        order_status_label=ORDER_STATUS_LABELS.get(order.status, order.status),
        payment_status=order.payment_status,
        transaction_code=tx.transaction_code,
        rsp_code=str(body.resultCode),
        message=body.message,
    )
