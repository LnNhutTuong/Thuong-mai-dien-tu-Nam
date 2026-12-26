"""Bộ sinh VietQR động (EMVCo CRC16-CCITT + VietQR image) và ký HMAC cho VNPay / MoMo."""
from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal
import hashlib
import hmac
import re
from urllib.parse import quote, quote_plus, urlencode

from app.core.config import settings


@dataclass(frozen=True)
class ProviderInitiationData:
    provider: str
    transfer_content: str | None = None
    qr_payload: str | None = None
    qr_image_url: str | None = None
    payment_url: str | None = None


def _tlv(tag: str, value: str) -> str:
    return f"{tag}{len(value):02d}{value}"


def compute_crc16_ccitt(data: str) -> str:
    """Tính CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) chuẩn EMVCo / NAPAS VietQR."""
    crc = 0xFFFF
    for b in data.encode("ascii"):
        crc ^= b << 8
        for _ in range(8):
            if crc & 0x8000:
                crc = ((crc << 1) ^ 0x1021) & 0xFFFF
            else:
                crc = (crc << 1) & 0xFFFF
    return f"{crc:04X}"


def normalize_transfer_content(order_code: str) -> str:
    """Chuẩn hóa nội dung chuyển khoản ngân hàng không dấu/ký tự đặc biệt để dễ đối soát tự động."""
    compact = re.sub(r"[^A-Za-z0-9]", "", order_code).upper()
    return f"MCT {compact}"


def build_vietqr_emvco_payload(
    *,
    bank_bin: str,
    account_no: str,
    amount: Decimal,
    transfer_content: str,
) -> str:
    """Sinh chuỗi EMVCo QR động chuẩn NAPAS 247 (AID A000000727, QRIBFTTA)."""
    beneficiary = _tlv("00", bank_bin.strip()) + _tlv("01", account_no.strip())
    napas_merchant = (
        _tlv("00", "A000000727")
        + _tlv("01", beneficiary)
        + _tlv("02", "QRIBFTTA")
    )
    amount_int = str(int(amount.quantize(Decimal("1"))))
    additional = _tlv("08", transfer_content[:50])

    body = (
        _tlv("00", "01")  # Payload Format Indicator
        + _tlv("01", "12")  # Dynamic QR (12)
        + _tlv("38", napas_merchant)
        + _tlv("53", "704")  # VND (ISO 4217 = 704)
        + _tlv("54", amount_int)
        + _tlv("58", "VN")
        + _tlv("62", additional)
        + "6304"
    )
    return body + compute_crc16_ccitt(body)


def build_vietqr_image_url(
    *,
    bank_bin: str,
    account_no: str,
    account_name: str,
    amount: Decimal,
    transfer_content: str,
) -> str:
    amount_int = int(amount.quantize(Decimal("1")))
    return (
        f"https://img.vietqr.io/image/{bank_bin.strip()}-{account_no.strip()}-compact2.png"
        f"?amount={amount_int}"
        f"&addInfo={quote(transfer_content)}"
        f"&accountName={quote(account_name)}"
    )


def sign_vnpay_params(params: dict[str, str], secret: str) -> str:
    """Ký HMAC-SHA512 cho VNPay v2.1.0 trên chuỗi query đã sắp xếp theo alphabet."""
    sorted_items = sorted((k, str(v)) for k, v in params.items() if v is not None and str(v) != "")
    query_str = "&".join(f"{quote_plus(k)}={quote_plus(v)}" for k, v in sorted_items)
    return hmac.new(secret.encode("utf-8"), query_str.encode("utf-8"), hashlib.sha512).hexdigest()


def build_vnpay_payment_url(
    *,
    transaction_code: str,
    order_code: str,
    amount: Decimal,
    client_ip: str | None = None,
    return_url: str | None = None,
    now: datetime | None = None,
) -> str:
    ts = (now or datetime.now(UTC)).strftime("%Y%m%d%H%M%S")
    amount_vnp = str(int((amount * Decimal("100")).quantize(Decimal("1"))))
    params = {
        "vnp_Version": "2.1.0",
        "vnp_Command": "pay",
        "vnp_TmnCode": settings.vnpay_tmn_code,
        "vnp_Amount": amount_vnp,
        "vnp_CurrCode": "VND",
        "vnp_TxnRef": transaction_code,
        "vnp_OrderInfo": f"Thanh toan don hang {order_code}",
        "vnp_OrderType": "other",
        "vnp_Locale": "vn",
        "vnp_ReturnUrl": return_url or settings.vnpay_return_url,
        "vnp_IpAddr": client_ip or "127.0.0.1",
        "vnp_CreateDate": ts,
    }
    secure_hash = sign_vnpay_params(params, settings.vnpay_hash_secret)
    sorted_items = sorted(params.items())
    query_str = "&".join(f"{quote_plus(k)}={quote_plus(str(v))}" for k, v in sorted_items)
    return f"{settings.vnpay_payment_url}?{query_str}&vnp_SecureHash={secure_hash}"


def verify_vnpay_signature(params: dict[str, str], secret: str | None = None) -> bool:
    provided = (params.get("vnp_SecureHash") or "").strip()
    if not provided:
        return False
    filtered = {
        k: str(v)
        for k, v in params.items()
        if k.startswith("vnp_") and k not in ("vnp_SecureHash", "vnp_SecureHashType")
    }
    expected = sign_vnpay_params(filtered, secret or settings.vnpay_hash_secret)
    return hmac.compare_digest(provided.lower(), expected.lower())


def sign_momo_create_request(
    *,
    access_key: str,
    amount_str: str,
    extra_data: str,
    ipn_url: str,
    order_id: str,
    order_info: str,
    partner_code: str,
    redirect_url: str,
    request_id: str,
    request_type: str,
    secret_key: str,
) -> str:
    raw = (
        f"accessKey={access_key}"
        f"&amount={amount_str}"
        f"&extraData={extra_data}"
        f"&ipnUrl={ipn_url}"
        f"&orderId={order_id}"
        f"&orderInfo={order_info}"
        f"&partnerCode={partner_code}"
        f"&redirectUrl={redirect_url}"
        f"&requestId={request_id}"
        f"&requestType={request_type}"
    )
    return hmac.new(secret_key.encode("utf-8"), raw.encode("utf-8"), hashlib.sha256).hexdigest()


def sign_momo_ipn_payload(
    *,
    access_key: str,
    amount: int,
    extra_data: str,
    message: str,
    order_id: str,
    order_info: str,
    order_type: str,
    partner_code: str,
    pay_type: str,
    request_id: str,
    response_time: int,
    result_code: int,
    trans_id: int | str,
    secret_key: str | None = None,
) -> str:
    raw = (
        f"accessKey={access_key}"
        f"&amount={amount}"
        f"&extraData={extra_data}"
        f"&message={message}"
        f"&orderId={order_id}"
        f"&orderInfo={order_info}"
        f"&orderType={order_type}"
        f"&partnerCode={partner_code}"
        f"&payType={pay_type}"
        f"&requestId={request_id}"
        f"&responseTime={response_time}"
        f"&resultCode={result_code}"
        f"&transId={trans_id}"
    )
    key = secret_key or settings.momo_secret_key
    return hmac.new(key.encode("utf-8"), raw.encode("utf-8"), hashlib.sha256).hexdigest()


def build_momo_payment_url(
    *,
    transaction_code: str,
    order_code: str,
    amount: Decimal,
    redirect_url: str | None = None,
) -> str:
    amount_str = str(int(amount.quantize(Decimal("1"))))
    extra_data = ""
    order_info = f"Thanh toan don hang {order_code}"
    request_type = "captureWallet"
    redir = redirect_url or settings.momo_redirect_url
    sig = sign_momo_create_request(
        access_key=settings.momo_access_key,
        amount_str=amount_str,
        extra_data=extra_data,
        ipn_url=settings.momo_ipn_url,
        order_id=transaction_code,
        order_info=order_info,
        partner_code=settings.momo_partner_code,
        redirect_url=redir,
        request_id=transaction_code,
        request_type=request_type,
        secret_key=settings.momo_secret_key,
    )
    qs = urlencode(
        {
            "partnerCode": settings.momo_partner_code,
            "requestId": transaction_code,
            "orderId": transaction_code,
            "amount": amount_str,
            "orderInfo": order_info,
            "redirectUrl": redir,
            "ipnUrl": settings.momo_ipn_url,
            "requestType": request_type,
            "signature": sig,
        }
    )
    return f"{settings.momo_endpoint_url}?{qs}"


def build_provider_initiation(
    *,
    provider: str,
    transaction_code: str,
    order_code: str,
    amount: Decimal,
    client_ip: str | None = None,
    return_url: str | None = None,
) -> ProviderInitiationData:
    if provider == "vietqr":
        content = normalize_transfer_content(order_code)
        qr_payload = build_vietqr_emvco_payload(
            bank_bin=settings.vietqr_bank_bin,
            account_no=settings.vietqr_account_no,
            amount=amount,
            transfer_content=content,
        )
        qr_image = build_vietqr_image_url(
            bank_bin=settings.vietqr_bank_bin,
            account_no=settings.vietqr_account_no,
            account_name=settings.vietqr_account_name,
            amount=amount,
            transfer_content=content,
        )
        return ProviderInitiationData(
            provider="vietqr",
            transfer_content=content,
            qr_payload=qr_payload,
            qr_image_url=qr_image,
        )

    if provider == "vnpay":
        url = build_vnpay_payment_url(
            transaction_code=transaction_code,
            order_code=order_code,
            amount=amount,
            client_ip=client_ip,
            return_url=return_url,
        )
        return ProviderInitiationData(provider="vnpay", payment_url=url)

    if provider == "momo":
        url = build_momo_payment_url(
            transaction_code=transaction_code,
            order_code=order_code,
            amount=amount,
            redirect_url=return_url,
        )
        return ProviderInitiationData(provider="momo", payment_url=url)

    return ProviderInitiationData(provider="cod")
