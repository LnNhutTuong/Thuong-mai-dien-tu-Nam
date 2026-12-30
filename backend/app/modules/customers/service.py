from datetime import UTC, datetime
import hmac
import re

import httpx
from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    UnauthorizedError,
    UnprocessableError,
)
from app.core.security import create_customer_access_token
from app.modules.customers.invoice_pdf import build_invoice_pdf
from app.modules.customers.loyalty import (
    QR_SCAN_BONUS_POINTS,
    award_points_in_tx,
    normalize_vn_phone,
)
from app.modules.customers.models import (
    LOYALTY_TIER_MAP,
    LOYALTY_TIERS,
    Customer,
    CustomerAddress,
    LoyaltyTransaction,
)
from app.modules.customers.otp_store import otp_store
from app.modules.customers.schemas import (
    CustomerAddressIn,
    CustomerAddressOut,
    CustomerAddressUpdateIn,
    CustomerAuthOut,
    CustomerProfileOut,
    CustomerProfileUpdateIn,
    LoyaltyOverviewOut,
    LoyaltyTierInfoOut,
    LoyaltyTransactionOut,
    OAuthLoginIn,
    OtpRequestIn,
    OtpRequestOut,
    OtpVerifyIn,
    QrScanRewardIn,
    QrScanRewardOut,
    TraceQrWebhookIn,
)
from app.modules.orders.models import (
    ORDER_STATUS_LABELS,
    PAYMENT_METHOD_LABELS,
    PAYMENT_STATUS_LABELS,
    Order,
    OrderItem,
)
from app.modules.orders.schemas import OrderOut
from app.modules.orders.service import _build_order_out

_VN_PHONE_RE = re.compile(r"^0\d{8,10}$")


def _validate_vn_phone(raw: str) -> str:
    norm = normalize_vn_phone(raw)
    if not norm or not _VN_PHONE_RE.match(norm):
        raise UnprocessableError("Số điện thoại Việt Nam không hợp lệ (ví dụ: 0909123456)")
    return norm


def _tier_info(customer: Customer) -> LoyaltyTierInfoOut:
    code = customer.loyalty_tier
    label, _min_pts, disc = LOYALTY_TIER_MAP.get(code, ("Hạng Đồng", 0, 0))
    next_tier: str | None = None
    next_label: str | None = None
    to_next = 0
    for t_code, t_label, t_min, _t_disc in LOYALTY_TIERS:
        if t_min > customer.lifetime_points:
            next_tier = t_code
            next_label = t_label
            to_next = t_min - customer.lifetime_points
            break
    return LoyaltyTierInfoOut(
        tier=code,
        tier_label=label,
        discount_percent=disc,
        loyalty_points=customer.loyalty_points,
        lifetime_points=customer.lifetime_points,
        next_tier=next_tier,
        next_tier_label=next_label,
        points_to_next_tier=to_next,
    )


def _profile_out(customer: Customer) -> CustomerProfileOut:
    ti = _tier_info(customer)
    return CustomerProfileOut(
        id=customer.id,
        phone=customer.phone,
        email=customer.email,
        full_name=customer.full_name,
        avatar_url=customer.avatar_url,
        oauth_provider=customer.oauth_provider,
        loyalty_points=ti.loyalty_points,
        lifetime_points=ti.lifetime_points,
        loyalty_tier=ti.tier,
        loyalty_tier_label=ti.tier_label,
        discount_percent=ti.discount_percent,
        next_tier=ti.next_tier,
        next_tier_label=ti.next_tier_label,
        points_to_next_tier=ti.points_to_next_tier,
        last_login_at=customer.last_login_at,
        created_at=customer.created_at,
    )


def _address_out(a: CustomerAddress) -> CustomerAddressOut:
    return CustomerAddressOut(
        id=a.id,
        label=a.label,
        recipient_name=a.recipient_name,
        phone=a.phone,
        province=a.province,
        ward=a.ward,
        street_address=a.street_address,
        is_default=a.is_default,
        created_at=a.created_at,
        updated_at=a.updated_at,
    )


# ---------------- T11.2: Đăng nhập SĐT/OTP (Redis TTL) & Google/Zalo OAuth ----------------
async def request_otp(body: OtpRequestIn) -> OtpRequestOut:
    phone = _validate_vn_phone(body.phone)
    code, ttl = await otp_store.issue_otp(phone)
    return OtpRequestOut(
        sent=True,
        phone=phone,
        expires_in_seconds=ttl,
        dev_otp=code if settings.otp_dev_echo else None,
        message=f"Mã xác thực OTP đã được gửi đến {phone} (hiệu lực {ttl // 60} phút)",
    )


async def verify_otp_and_login(db: AsyncSession, body: OtpVerifyIn) -> CustomerAuthOut:
    phone = _validate_vn_phone(body.phone)
    ok, msg = await otp_store.verify_otp(phone, body.otp)
    if not ok:
        raise UnauthorizedError(msg)

    now = datetime.now(UTC)
    customer = await db.scalar(select(Customer).where(Customer.phone == phone))
    is_new = False
    if customer is None:
        is_new = True
        name = (body.full_name or "").strip() or f"Khách hàng {phone[-4:]}"
        customer = Customer(
            phone=phone,
            full_name=name,
            loyalty_points=0,
            lifetime_points=0,
            loyalty_tier="dong",
            is_active=True,
            last_login_at=now,
        )
        db.add(customer)
        await db.flush()
    else:
        if not customer.is_active:
            raise ForbiddenError("Tài khoản khách hàng đang bị tạm khóa")
        customer.last_login_at = now
        if body.full_name and body.full_name.strip() and not customer.full_name.strip():
            customer.full_name = body.full_name.strip()

    # Tự động liên kết các đơn đặt trước đó bằng cùng SĐT vào tài khoản khách hàng
    await db.execute(
        update(Order)
        .where(Order.ecom_customer_id.is_(None), Order.customer_phone == phone)
        .values(ecom_customer_id=customer.id)
    )
    await db.commit()
    await db.refresh(customer)

    token = create_customer_access_token(customer.id)
    return CustomerAuthOut(
        access_token=token,
        is_new_customer=is_new,
        customer=_profile_out(customer),
    )


async def _resolve_oauth_identity(provider: str, body: OAuthLoginIn) -> tuple[str, str | None, str, str | None]:
    """Xác thực token OAuth Google/Zalo (live nếu có token & cấu hình, hoặc payload dev chuẩn hóa)."""
    if provider == "google" and body.id_token and settings.google_oauth_client_id.strip():
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(
                "https://oauth2.googleapis.com/tokeninfo",
                params={"id_token": body.id_token},
            )
            if resp.status_code != 200:
                raise UnauthorizedError("Google ID Token không hợp lệ hoặc đã hết hạn")
            data = resp.json()
            if data.get("aud") != settings.google_oauth_client_id.strip():
                raise UnauthorizedError("Google ID Token không khớp ứng dụng")
            return (
                str(data["sub"]),
                data.get("email"),
                str(data.get("name") or data.get("email") or "Khách hàng Google"),
                data.get("picture"),
            )

    if provider == "zalo" and body.access_token and settings.zalo_app_id.strip():
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(
                "https://graph.zalo.me/v2.0/me",
                params={"fields": "id,name,picture"},
                headers={"access_token": body.access_token},
            )
            if resp.status_code != 200:
                raise UnauthorizedError("Zalo Access Token không hợp lệ")
            data = resp.json()
            if not data.get("id"):
                raise UnauthorizedError("Không lấy được định danh từ Zalo OAuth")
            pic = (data.get("picture") or {}).get("data", {}).get("url")
            return str(data["id"]), None, str(data.get("name") or "Khách hàng Zalo"), pic

    # Chế độ phát triển / kiểm thử offline khi chưa cấu hình Client ID live
    sub = (body.oauth_sub or "").strip()
    if not sub:
        raise UnprocessableError(f"Thiếu thông tin định danh OAuth ({provider})")
    email = body.email.strip().lower() if body.email and body.email.strip() else None
    full_name = (body.full_name or "").strip() or (email.split("@")[0] if email else f"Khách {provider.title()}")
    return sub, email, full_name, body.avatar_url


async def oauth_login(db: AsyncSession, provider: str, body: OAuthLoginIn) -> CustomerAuthOut:
    prov = provider.strip().lower()
    if prov not in ("google", "zalo"):
        raise UnprocessableError("Chỉ hỗ trợ đăng nhập OAuth qua Google hoặc Zalo")

    oauth_sub, email, full_name, avatar_url = await _resolve_oauth_identity(prov, body)
    phone = _validate_vn_phone(body.phone) if body.phone and body.phone.strip() else None
    now = datetime.now(UTC)

    customer = await db.scalar(
        select(Customer).where(Customer.oauth_provider == prov, Customer.oauth_sub == oauth_sub)
    )
    if customer is None and email:
        customer = await db.scalar(select(Customer).where(Customer.email == email))
    if customer is None and phone:
        customer = await db.scalar(select(Customer).where(Customer.phone == phone))

    is_new = False
    if customer is None:
        is_new = True
        customer = Customer(
            phone=phone,
            email=email,
            full_name=full_name,
            avatar_url=avatar_url,
            oauth_provider=prov,
            oauth_sub=oauth_sub,
            loyalty_points=0,
            lifetime_points=0,
            loyalty_tier="dong",
            is_active=True,
            last_login_at=now,
        )
        db.add(customer)
        await db.flush()
    else:
        if not customer.is_active:
            raise ForbiddenError("Tài khoản khách hàng đang bị tạm khóa")
        customer.oauth_provider = customer.oauth_provider or prov
        customer.oauth_sub = customer.oauth_sub or oauth_sub
        if avatar_url and not customer.avatar_url:
            customer.avatar_url = avatar_url
        if email and not customer.email:
            customer.email = email
        customer.last_login_at = now

    await db.commit()
    await db.refresh(customer)
    token = create_customer_access_token(customer.id)
    return CustomerAuthOut(
        access_token=token,
        is_new_customer=is_new,
        customer=_profile_out(customer),
    )


# ---------------- Hồ sơ & Sổ địa chỉ (T11.3) ----------------
async def get_profile(customer: Customer) -> CustomerProfileOut:
    return _profile_out(customer)


async def update_profile(
    db: AsyncSession, customer: Customer, body: CustomerProfileUpdateIn
) -> CustomerProfileOut:
    data = body.model_dump(exclude_unset=True)
    if "full_name" in data and data["full_name"] is not None:
        customer.full_name = data["full_name"].strip()
    if "email" in data:
        email = data["email"].strip().lower() if data["email"] and data["email"].strip() else None
        customer.email = email
    if "phone" in data:
        customer.phone = _validate_vn_phone(data["phone"]) if data["phone"] and data["phone"].strip() else None
    if "avatar_url" in data:
        customer.avatar_url = data["avatar_url"].strip() if data["avatar_url"] else None

    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Số điện thoại hoặc email này đã được sử dụng bởi tài khoản khác")
    await db.refresh(customer)
    return _profile_out(customer)


async def list_addresses(db: AsyncSession, customer: Customer) -> list[CustomerAddressOut]:
    rows = (
        await db.scalars(
            select(CustomerAddress)
            .where(CustomerAddress.customer_id == customer.id)
            .order_by(CustomerAddress.is_default.desc(), CustomerAddress.id.desc())
        )
    ).all()
    return [_address_out(a) for a in rows]


async def create_address(
    db: AsyncSession, customer: Customer, body: CustomerAddressIn
) -> CustomerAddressOut:
    phone = _validate_vn_phone(body.phone)
    existing_count = len(
        (await db.scalars(select(CustomerAddress.id).where(CustomerAddress.customer_id == customer.id))).all()
    )
    make_default = body.is_default or existing_count == 0
    if make_default:
        await db.execute(
            update(CustomerAddress)
            .where(CustomerAddress.customer_id == customer.id)
            .values(is_default=False)
        )

    addr = CustomerAddress(
        customer_id=customer.id,
        label=body.label,
        recipient_name=body.recipient_name,
        phone=phone,
        province=body.province,
        ward=body.ward,
        street_address=body.street_address,
        is_default=make_default,
    )
    db.add(addr)
    await db.commit()
    await db.refresh(addr)
    return _address_out(addr)


async def update_address(
    db: AsyncSession, customer: Customer, address_id: int, body: CustomerAddressUpdateIn
) -> CustomerAddressOut:
    addr = await db.get(CustomerAddress, address_id)
    if not addr or addr.customer_id != customer.id:
        raise NotFoundError("Không tìm thấy địa chỉ trong sổ địa chỉ của bạn")

    data = body.model_dump(exclude_unset=True)
    if data.get("is_default") is True:
        await db.execute(
            update(CustomerAddress)
            .where(CustomerAddress.customer_id == customer.id, CustomerAddress.id != addr.id)
            .values(is_default=False)
        )
    if "phone" in data and data["phone"] is not None:
        data["phone"] = _validate_vn_phone(data["phone"])
    for k, v in data.items():
        setattr(addr, k, v.strip() if isinstance(v, str) else v)

    await db.commit()
    await db.refresh(addr)
    return _address_out(addr)


async def delete_address(db: AsyncSession, customer: Customer, address_id: int) -> None:
    addr = await db.get(CustomerAddress, address_id)
    if not addr or addr.customer_id != customer.id:
        raise NotFoundError("Không tìm thấy địa chỉ trong sổ địa chỉ của bạn")
    was_default = addr.is_default
    await db.delete(addr)
    await db.flush()
    if was_default:
        next_addr = await db.scalar(
            select(CustomerAddress)
            .where(CustomerAddress.customer_id == customer.id)
            .order_by(CustomerAddress.id.desc())
            .limit(1)
        )
        if next_addr:
            next_addr.is_default = True
    await db.commit()


# ---------------- Lịch sử Đơn hàng & Xuất Hóa đơn PDF (T11.3) ----------------
def _customer_order_filter(customer: Customer):
    if customer.phone:
        return or_(Order.ecom_customer_id == customer.id, Order.customer_phone == customer.phone)
    return Order.ecom_customer_id == customer.id


async def list_customer_orders(db: AsyncSession, customer: Customer) -> list[OrderOut]:
    orders = (
        await db.scalars(
            select(Order).where(_customer_order_filter(customer)).order_by(Order.id.desc())
        )
    ).all()
    return [await _build_order_out(db, o) for o in orders]


async def _get_owned_order(db: AsyncSession, customer: Customer, order_code: str) -> Order:
    order = await db.scalar(select(Order).where(Order.order_code == order_code.strip()))
    if not order:
        raise NotFoundError("Không tìm thấy đơn hàng")
    owns = order.ecom_customer_id == customer.id or (
        bool(customer.phone) and order.customer_phone == customer.phone
    )
    if not owns:
        raise ForbiddenError("Bạn không có quyền truy cập đơn hàng này")
    return order


async def get_customer_order_detail(
    db: AsyncSession, customer: Customer, order_code: str
) -> OrderOut:
    order = await _get_owned_order(db, customer, order_code)
    return await _build_order_out(db, order)


async def generate_customer_invoice_pdf(
    db: AsyncSession, customer: Customer, order_code: str
) -> tuple[bytes, str]:
    order = await _get_owned_order(db, customer, order_code)
    items = (
        await db.scalars(
            select(OrderItem).where(OrderItem.order_id == order.id).order_by(OrderItem.position)
        )
    ).all()
    pdf_bytes = build_invoice_pdf(
        order_code=order.order_code,
        created_at_str=order.created_at.strftime("%d/%m/%Y %H:%M"),
        status_label=ORDER_STATUS_LABELS.get(order.status, order.status),
        payment_method_label=PAYMENT_METHOD_LABELS.get(order.payment_method, order.payment_method),
        payment_status_label=PAYMENT_STATUS_LABELS.get(order.payment_status, order.payment_status),
        customer_name=order.customer_name,
        customer_phone=order.customer_phone,
        shipping_address=order.shipping_address,
        tracking_no=order.tracking_no,
        items=[
            {
                "product_name": it.product_name,
                "quantity": it.quantity,
                "unit": it.unit,
                "line_total": it.line_total,
                "batch_code": it.batch_code,
            }
            for it in items
        ],
        subtotal_amount=order.subtotal_amount,
        shipping_fee=order.shipping_fee,
        discount_amount=order.discount_amount,
        total_amount=order.total_amount,
    )
    return pdf_bytes, f"HoaDon-{order.order_code}.pdf"


# ---------------- Tích điểm & Hạng thành viên (T11.4) ----------------
async def get_loyalty_overview(db: AsyncSession, customer: Customer) -> LoyaltyOverviewOut:
    txs = (
        await db.scalars(
            select(LoyaltyTransaction)
            .where(LoyaltyTransaction.customer_id == customer.id)
            .order_by(LoyaltyTransaction.id.desc())
            .limit(100)
        )
    ).all()
    return LoyaltyOverviewOut(
        summary=_tier_info(customer),
        transactions=[
            LoyaltyTransactionOut(
                id=t.id,
                points=t.points,
                balance_after=t.balance_after,
                reason=t.reason,
                reference_type=t.reference_type,
                reference_id=t.reference_id,
                created_at=t.created_at,
            )
            for t in txs
        ],
    )


async def claim_qr_scan_reward(
    db: AsyncSession, customer: Customer, body: QrScanRewardIn
) -> QrScanRewardOut:
    serial = body.qr_serial.strip().upper()
    reason = f"Thưởng xác thực tem QR chính hãng {serial}" + (
        f" (Lô {body.batch_code.strip()})" if body.batch_code and body.batch_code.strip() else ""
    )
    _tx, already = await award_points_in_tx(
        db,
        customer=customer,
        points=QR_SCAN_BONUS_POINTS,
        reason=reason,
        reference_type="qr_scan",
        reference_id=serial,
    )
    await db.commit()
    await db.refresh(customer)
    ti = _tier_info(customer)
    if already:
        return QrScanRewardOut(
            awarded=False,
            already_claimed=True,
            points_added=0,
            loyalty_points=ti.loyalty_points,
            lifetime_points=ti.lifetime_points,
            loyalty_tier=ti.tier,
            loyalty_tier_label=ti.tier_label,
            message=f"Tem QR {serial} đã được tích điểm trước đó",
        )
    return QrScanRewardOut(
        awarded=True,
        already_claimed=False,
        points_added=QR_SCAN_BONUS_POINTS,
        loyalty_points=ti.loyalty_points,
        lifetime_points=ti.lifetime_points,
        loyalty_tier=ti.tier,
        loyalty_tier_label=ti.tier_label,
        message=f"Chúc mừng! Bạn vừa nhận +{QR_SCAN_BONUS_POINTS} điểm xác thực chính hãng",
    )


async def handle_trace_qr_webhook(
    db: AsyncSession,
    webhook_secret: str | None,
    body: TraceQrWebhookIn,
) -> QrScanRewardOut:
    """Webhook từ Dự án 3 (TXNG) báo khách đã quét tem QR chính hãng -> tự cộng điểm & nâng hạng."""
    if not webhook_secret or not hmac.compare_digest(
        webhook_secret.strip(), settings.trace_webhook_secret
    ):
        raise UnauthorizedError("Xác thực secret Webhook TXNG (Dự án 3) không hợp lệ")

    customer: Customer | None = None
    if body.customer_id is not None:
        customer = await db.get(Customer, body.customer_id)
    if customer is None and body.phone:
        norm_phone = normalize_vn_phone(body.phone)
        if norm_phone:
            customer = await db.scalar(select(Customer).where(Customer.phone == norm_phone))
    if customer is None:
        raise NotFoundError("Không tìm thấy tài khoản khách hàng để cộng điểm QR")

    serial = body.qr_serial.strip().upper()
    reason = f"Quét QR chính hãng TXNG #{serial}" + (
        f" (Lô {body.batch_code.strip()})" if body.batch_code else ""
    )
    _tx, already = await award_points_in_tx(
        db,
        customer=customer,
        points=body.points,
        reason=reason,
        reference_type="qr_scan",
        reference_id=serial,
    )
    await db.commit()
    await db.refresh(customer)
    ti = _tier_info(customer)
    return QrScanRewardOut(
        awarded=not already,
        already_claimed=already,
        points_added=0 if already else body.points,
        loyalty_points=ti.loyalty_points,
        lifetime_points=ti.lifetime_points,
        loyalty_tier=ti.tier,
        loyalty_tier_label=ti.tier_label,
        message=(
            f"Tem QR {serial} đã được cộng điểm trước đó"
            if already
            else f"Đã cộng +{body.points} điểm từ sự kiện quét QR Dự án 3"
        ),
    )
