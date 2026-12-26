"""Adapter chuẩn hóa BaseShippingProvider cho GHTK, GHN và Viettel Post (T09.2)."""
from abc import ABC, abstractmethod
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from decimal import Decimal
import hashlib
import hmac
import re
import unicodedata
import uuid

import httpx

from app.core.config import settings
from app.core.errors import UnprocessableError


@dataclass(frozen=True)
class ShippingRateRequest:
    province: str
    district: str
    ward: str | None
    address: str | None
    weight_grams: int
    order_value: Decimal = Decimal("0")
    ghn_to_district_id: int | None = None
    ghn_to_ward_code: str | None = None


@dataclass(frozen=True)
class ShippingQuote:
    provider: str
    provider_name: str
    service_name: str
    fee: Decimal
    insurance_fee: Decimal
    total_fee: Decimal
    estimated_days: str
    mode: str = "sandbox"


@dataclass(frozen=True)
class CreateShipmentRequest:
    order_code: str
    receiver_name: str
    receiver_phone: str
    receiver_address: str
    receiver_province: str
    receiver_district: str
    receiver_ward: str
    weight_grams: int
    order_value: Decimal
    cod_amount: Decimal
    items_summary: list[dict] = field(default_factory=list)
    note: str = ""
    ghn_to_district_id: int | None = None
    ghn_to_ward_code: str | None = None


@dataclass(frozen=True)
class ShipmentCreatedResult:
    provider: str
    provider_name: str
    tracking_no: str
    fee: Decimal
    shipping_status: str
    raw_status: str
    estimated_delivery: str | None = None
    mode: str = "sandbox"


@dataclass(frozen=True)
class TrackingEvent:
    status: str
    raw_status: str
    description: str
    location: str | None
    timestamp: str
    provider: str


@dataclass(frozen=True)
class TrackingResult:
    tracking_no: str
    provider: str
    provider_name: str
    status: str
    raw_status: str
    events: list[TrackingEvent] = field(default_factory=list)
    mode: str = "sandbox"


@dataclass(frozen=True)
class ParsedShippingWebhook:
    tracking_no: str
    normalized_status: str
    raw_status: str
    description: str
    location: str | None
    event_time: str
    cod_collected: bool = False


def _strip_accents(text: str) -> str:
    s = unicodedata.normalize("NFD", text.lower().strip())
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", s)


def _zone_tier(province: str) -> int:
    """Phân vùng từ kho xuất Cần Thơ: 0=Nội tỉnh, 1=ĐBSCL/Miền Nam, 2=Miền Trung/Bắc."""
    norm = _strip_accents(province)
    if "can tho" in norm:
        return 0
    south = (
        "ho chi minh", "hcm", "tp hcm", "binh duong", "dong nai", "long an", "tien giang",
        "ben tre", "vinh long", "tra vinh", "dong thap", "an giang", "kien giang",
        "hau giang", "soc trang", "bac lieu", "ca mau", "tay ninh", "ba ria", "vung tau",
    )
    if any(k in norm for k in south):
        return 1
    return 2


def _sandbox_tariff(base_by_zone: tuple[int, int, int], step_500g: int, weight_grams: int, province: str) -> Decimal:
    tier = _zone_tier(province)
    base = base_by_zone[tier]
    extra_blocks = max(0, (max(100, weight_grams) - 500 + 499) // 500)
    return Decimal(base + extra_blocks * step_500g).quantize(Decimal("0.01"))


def _verify_secret_or_hmac(raw_body: bytes, headers: Mapping[str, str], expected_secret: str) -> bool:
    """Xác thực Webhook 3PL chống giả mạo bằng constant-time compare (Secret, Token, hoặc HMAC-SHA256)."""
    if not expected_secret:
        return False
    lowered = {k.lower(): v for k, v in headers.items()}

    # 1. Header trực tiếp: X-Webhook-Secret / Token / Authorization: Bearer|Apikey
    for key in ("x-webhook-secret", "token", "x-ghtk-token", "x-ghn-token"):
        val = (lowered.get(key) or "").strip()
        if val and hmac.compare_digest(val, expected_secret):
            return True

    auth = (lowered.get("authorization") or "").strip()
    if auth:
        parts = auth.split(None, 1)
        if len(parts) == 2 and parts[0].lower() in ("bearer", "apikey", "token"):
            if hmac.compare_digest(parts[1].strip(), expected_secret):
                return True

    # 2. Chữ ký HMAC-SHA256 trên raw body (X-Webhook-Signature / X-Signature / X-Hub-Signature-256)
    for key in ("x-webhook-signature", "x-signature", "x-hub-signature-256"):
        sig = (lowered.get(key) or "").strip().lower()
        if not sig:
            continue
        if sig.startswith("sha256="):
            sig = sig[7:]
        computed = hmac.new(expected_secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest().lower()
        if hmac.compare_digest(sig, computed):
            return True

    return False


def _http_client() -> httpx.AsyncClient:
    """Factory riêng để unit test có thể mock HTTP 3PL mà không ảnh hưởng pytest AsyncClient."""
    return httpx.AsyncClient(timeout=settings.shipping_timeout_seconds)


class BaseShippingProvider(ABC):
    """Giao diện Adapter chuẩn hóa cho mọi đơn vị vận chuyển 3PL (T09.2)."""

    code: str
    display_name: str

    @abstractmethod
    async def calculate_fee(self, req: ShippingRateRequest) -> ShippingQuote:
        ...

    @abstractmethod
    async def create_shipment(self, req: CreateShipmentRequest) -> ShipmentCreatedResult:
        ...

    @abstractmethod
    async def track_shipment(self, tracking_no: str) -> TrackingResult:
        ...

    @abstractmethod
    def verify_webhook(self, raw_body: bytes, headers: Mapping[str, str]) -> bool:
        ...

    @abstractmethod
    def parse_webhook(self, payload: dict) -> ParsedShippingWebhook:
        ...


# ---------------- 1. Giao Hàng Tiết Kiệm (GHTK) ----------------
GHTK_STATUS_MAP: dict[str, str] = {
    "-1": "cancelled",
    "1": "ready_to_pick",
    "2": "ready_to_pick",
    "3": "picked",
    "4": "out_for_delivery",
    "5": "delivered",
    "6": "delivered",
    "7": "delivery_failed",
    "8": "ready_to_pick",
    "9": "delivery_failed",
    "10": "in_transit",
    "11": "returned",
    "12": "ready_to_pick",
    "13": "returned",
    "20": "returned",
    "21": "returned",
    "45": "delivered",
    "49": "delivery_failed",
}


class GhtkProvider(BaseShippingProvider):
    code = "ghtk"
    display_name = "Giao Hàng Tiết Kiệm (GHTK)"

    async def calculate_fee(self, req: ShippingRateRequest) -> ShippingQuote:
        if settings.ghtk_api_token.strip():
            params = {
                "pick_province": settings.shipping_origin_province,
                "pick_district": settings.shipping_origin_district,
                "province": req.province,
                "district": req.district,
                "weight": max(100, req.weight_grams),
                "value": int(req.order_value),
                "transport": "road",
            }
            async with _http_client() as client:
                resp = await client.get(
                    f"{settings.ghtk_api_url.rstrip('/')}/services/shipment/fee",
                    params=params,
                    headers={"Token": settings.ghtk_api_token.strip()},
                )
                resp.raise_for_status()
                data = resp.json()
            if not data.get("success") or "fee" not in data:
                raise UnprocessableError(data.get("message") or "GHTK không thể tính phí cho tuyến này")
            fee_info = data["fee"]
            fee = Decimal(str(fee_info.get("fee", 0))).quantize(Decimal("0.01"))
            ins = Decimal(str(fee_info.get("insurance_fee", 0))).quantize(Decimal("0.01"))
            return ShippingQuote(
                provider=self.code,
                provider_name=self.display_name,
                service_name="GHTK Đường bộ tiêu chuẩn",
                fee=fee,
                insurance_fee=ins,
                total_fee=(fee + ins).quantize(Decimal("0.01")),
                estimated_days="2–3 ngày",
                mode="live",
            )

        fee = _sandbox_tariff((18000, 26000, 34000), 3500, req.weight_grams, req.province)
        ins = (
            (req.order_value * Decimal("0.005")).quantize(Decimal("1"))
            if req.order_value >= Decimal("1000000")
            else Decimal("0.00")
        )
        eta = ("1 ngày", "1–2 ngày", "2–4 ngày")[_zone_tier(req.province)]
        return ShippingQuote(
            provider=self.code,
            provider_name=self.display_name,
            service_name="GHTK Đường bộ tiêu chuẩn",
            fee=fee,
            insurance_fee=ins,
            total_fee=(fee + ins).quantize(Decimal("0.01")),
            estimated_days=eta,
            mode="sandbox",
        )

    async def create_shipment(self, req: CreateShipmentRequest) -> ShipmentCreatedResult:
        if settings.ghtk_api_token.strip():
            payload = {
                "products": req.items_summary
                or [{"name": f"Đơn hàng {req.order_code}", "weight": round(req.weight_grams / 1000, 3), "quantity": 1}],
                "order": {
                    "id": req.order_code,
                    "pick_name": settings.shipping_origin_name,
                    "pick_address": settings.shipping_origin_address,
                    "pick_province": settings.shipping_origin_province,
                    "pick_district": settings.shipping_origin_district,
                    "pick_tel": settings.shipping_origin_phone,
                    "tel": req.receiver_phone,
                    "name": req.receiver_name,
                    "address": req.receiver_address,
                    "province": req.receiver_province,
                    "district": req.receiver_district,
                    "ward": req.receiver_ward or "Phường 1",
                    "hamlet": "Khác",
                    "is_freeship": "1",
                    "pick_money": int(req.cod_amount),
                    "value": int(req.order_value),
                    "note": req.note,
                },
            }
            async with _http_client() as client:
                resp = await client.post(
                    f"{settings.ghtk_api_url.rstrip('/')}/services/shipment/order",
                    json=payload,
                    headers={"Token": settings.ghtk_api_token.strip()},
                )
                resp.raise_for_status()
                data = resp.json()
            if not data.get("success") or "order" not in data:
                raise UnprocessableError(data.get("message") or "Tạo vận đơn GHTK thất bại")
            ord_info = data["order"]
            return ShipmentCreatedResult(
                provider=self.code,
                provider_name=self.display_name,
                tracking_no=str(ord_info["label"]),
                fee=Decimal(str(ord_info.get("fee", 0))).quantize(Decimal("0.01")),
                shipping_status="ready_to_pick",
                raw_status=str(ord_info.get("status_id", "2")),
                estimated_delivery=ord_info.get("estimated_deliver_time"),
                mode="live",
            )

        fee = _sandbox_tariff((18000, 26000, 34000), 3500, req.weight_grams, req.receiver_province)
        tracking_no = f"S888.{req.order_code.replace('-', '')}.{uuid.uuid4().hex[:6].upper()}"
        return ShipmentCreatedResult(
            provider=self.code,
            provider_name=self.display_name,
            tracking_no=tracking_no,
            fee=fee,
            shipping_status="ready_to_pick",
            raw_status="2",
            estimated_delivery="2–3 ngày",
            mode="sandbox",
        )

    async def track_shipment(self, tracking_no: str) -> TrackingResult:
        if settings.ghtk_api_token.strip():
            async with _http_client() as client:
                resp = await client.get(
                    f"{settings.ghtk_api_url.rstrip('/')}/services/shipment/v2/{tracking_no}",
                    headers={"Token": settings.ghtk_api_token.strip()},
                )
                resp.raise_for_status()
                data = resp.json()
            if not data.get("success") or "order" not in data:
                raise UnprocessableError(data.get("message") or "Không tra cứu được vận đơn GHTK")
            ord_info = data["order"]
            raw = str(ord_info.get("status", "2"))
            norm = GHTK_STATUS_MAP.get(raw, "in_transit")
            ts = str(ord_info.get("modified") or datetime.now(UTC).isoformat())
            return TrackingResult(
                tracking_no=tracking_no,
                provider=self.code,
                provider_name=self.display_name,
                status=norm,
                raw_status=raw,
                events=[
                    TrackingEvent(
                        status=norm,
                        raw_status=raw,
                        description=str(ord_info.get("status_text") or "Cập nhật từ GHTK"),
                        location=ord_info.get("address"),
                        timestamp=ts,
                        provider=self.code,
                    )
                ],
                mode="live",
            )

        return TrackingResult(
            tracking_no=tracking_no,
            provider=self.code,
            provider_name=self.display_name,
            status="ready_to_pick",
            raw_status="2",
            events=[],
            mode="sandbox",
        )

    def verify_webhook(self, raw_body: bytes, headers: Mapping[str, str]) -> bool:
        return _verify_secret_or_hmac(raw_body, headers, settings.ghtk_webhook_secret)

    def parse_webhook(self, payload: dict) -> ParsedShippingWebhook:
        tracking_no = str(payload.get("label_id") or payload.get("tracking_no") or "").strip()
        if not tracking_no:
            raise UnprocessableError("Thiếu mã vận đơn (label_id / tracking_no) trong webhook GHTK")
        raw = str(payload.get("status_id") if payload.get("status_id") is not None else payload.get("status", "")).strip()
        norm = GHTK_STATUS_MAP.get(raw, "in_transit")
        desc = str(payload.get("reason") or payload.get("status_text") or f"GHTK status {raw}").strip()
        ts = str(payload.get("action_time") or datetime.now(UTC).isoformat())
        return ParsedShippingWebhook(
            tracking_no=tracking_no,
            normalized_status=norm,
            raw_status=raw,
            description=desc,
            location=payload.get("location"),
            event_time=ts,
            cod_collected=(norm == "delivered"),
        )


# ---------------- 2. Giao Hàng Nhanh (GHN) ----------------
GHN_STATUS_MAP: dict[str, str] = {
    "ready_to_pick": "ready_to_pick",
    "picking": "ready_to_pick",
    "picked": "picked",
    "storing": "in_transit",
    "transporting": "in_transit",
    "sorting": "in_transit",
    "delivering": "out_for_delivery",
    "money_collect_delivering": "out_for_delivery",
    "delivered": "delivered",
    "delivery_fail": "delivery_failed",
    "waiting_to_return": "returned",
    "return": "returned",
    "return_transporting": "returned",
    "returning": "returned",
    "returned": "returned",
    "cancel": "cancelled",
    "exception": "delivery_failed",
}


class GhnProvider(BaseShippingProvider):
    code = "ghn"
    display_name = "Giao Hàng Nhanh (GHN)"

    def _headers(self) -> dict[str, str]:
        hdrs = {"Token": settings.ghn_api_token.strip()}
        if settings.ghn_shop_id.strip():
            hdrs["ShopId"] = settings.ghn_shop_id.strip()
        return hdrs

    async def calculate_fee(self, req: ShippingRateRequest) -> ShippingQuote:
        if settings.ghn_api_token.strip():
            payload = {
                "service_type_id": 2,
                "to_district_id": req.ghn_to_district_id or 1442,
                "to_ward_code": req.ghn_to_ward_code or "21211",
                "weight": max(100, req.weight_grams),
                "insurance_value": int(req.order_value),
            }
            async with _http_client() as client:
                resp = await client.post(
                    f"{settings.ghn_api_url.rstrip('/')}/v2/shipping-order/fee",
                    json=payload,
                    headers=self._headers(),
                )
                resp.raise_for_status()
                data = resp.json()
            if data.get("code") != 200 or not data.get("data"):
                raise UnprocessableError(data.get("message") or "GHN không thể tính phí cho tuyến này")
            d = data["data"]
            fee = Decimal(str(d.get("service_fee", 0))).quantize(Decimal("0.01"))
            ins = Decimal(str(d.get("insurance_fee", 0))).quantize(Decimal("0.01"))
            total = Decimal(str(d.get("total", fee + ins))).quantize(Decimal("0.01"))
            return ShippingQuote(
                provider=self.code,
                provider_name=self.display_name,
                service_name="GHN Chuyển phát nhanh",
                fee=fee,
                insurance_fee=ins,
                total_fee=total,
                estimated_days="1–2 ngày",
                mode="live",
            )

        fee = _sandbox_tariff((20000, 29000, 38000), 4000, req.weight_grams, req.province)
        ins = (
            (req.order_value * Decimal("0.005")).quantize(Decimal("1"))
            if req.order_value >= Decimal("1000000")
            else Decimal("0.00")
        )
        eta = ("Trong ngày / 1 ngày", "1–2 ngày", "2–3 ngày")[_zone_tier(req.province)]
        return ShippingQuote(
            provider=self.code,
            provider_name=self.display_name,
            service_name="GHN Chuyển phát nhanh",
            fee=fee,
            insurance_fee=ins,
            total_fee=(fee + ins).quantize(Decimal("0.01")),
            estimated_days=eta,
            mode="sandbox",
        )

    async def create_shipment(self, req: CreateShipmentRequest) -> ShipmentCreatedResult:
        if settings.ghn_api_token.strip():
            payload = {
                "payment_type_id": 1,
                "note": req.note or f"Đơn hàng {req.order_code}",
                "required_note": "CHOXEMHANGKHONGTHU",
                "client_order_code": req.order_code,
                "to_name": req.receiver_name,
                "to_phone": req.receiver_phone,
                "to_address": req.receiver_address,
                "to_ward_code": req.ghn_to_ward_code or "21211",
                "to_district_id": req.ghn_to_district_id or 1442,
                "cod_amount": int(req.cod_amount),
                "weight": max(100, req.weight_grams),
                "insurance_value": int(req.order_value),
                "service_type_id": 2,
                "items": req.items_summary
                or [{"name": f"Đơn hàng {req.order_code}", "quantity": 1, "weight": max(100, req.weight_grams)}],
            }
            async with _http_client() as client:
                resp = await client.post(
                    f"{settings.ghn_api_url.rstrip('/')}/v2/shipping-order/create",
                    json=payload,
                    headers=self._headers(),
                )
                resp.raise_for_status()
                data = resp.json()
            if data.get("code") != 200 or not data.get("data"):
                raise UnprocessableError(data.get("message") or "Tạo vận đơn GHN thất bại")
            d = data["data"]
            return ShipmentCreatedResult(
                provider=self.code,
                provider_name=self.display_name,
                tracking_no=str(d["order_code"]),
                fee=Decimal(str(d.get("total_fee", 0))).quantize(Decimal("0.01")),
                shipping_status="ready_to_pick",
                raw_status="ready_to_pick",
                estimated_delivery=d.get("expected_delivery_time"),
                mode="live",
            )

        fee = _sandbox_tariff((20000, 29000, 38000), 4000, req.weight_grams, req.receiver_province)
        tracking_no = f"GHN{uuid.uuid4().hex[:10].upper()}"
        return ShipmentCreatedResult(
            provider=self.code,
            provider_name=self.display_name,
            tracking_no=tracking_no,
            fee=fee,
            shipping_status="ready_to_pick",
            raw_status="ready_to_pick",
            estimated_delivery="1–2 ngày",
            mode="sandbox",
        )

    async def track_shipment(self, tracking_no: str) -> TrackingResult:
        if settings.ghn_api_token.strip():
            async with _http_client() as client:
                resp = await client.post(
                    f"{settings.ghn_api_url.rstrip('/')}/v2/shipping-order/detail",
                    json={"order_code": tracking_no},
                    headers=self._headers(),
                )
                resp.raise_for_status()
                data = resp.json()
            if data.get("code") != 200 or not data.get("data"):
                raise UnprocessableError(data.get("message") or "Không tra cứu được vận đơn GHN")
            d = data["data"]
            raw = str(d.get("status", "ready_to_pick")).lower()
            norm = GHN_STATUS_MAP.get(raw, "in_transit")
            events = [
                TrackingEvent(
                    status=GHN_STATUS_MAP.get(str(log.get("status", "")).lower(), "in_transit"),
                    raw_status=str(log.get("status", "")),
                    description=f"GHN: {log.get('status', '')}",
                    location=None,
                    timestamp=str(log.get("updated_date") or datetime.now(UTC).isoformat()),
                    provider=self.code,
                )
                for log in (d.get("log") or [])
            ]
            return TrackingResult(
                tracking_no=tracking_no,
                provider=self.code,
                provider_name=self.display_name,
                status=norm,
                raw_status=raw,
                events=events,
                mode="live",
            )

        return TrackingResult(
            tracking_no=tracking_no,
            provider=self.code,
            provider_name=self.display_name,
            status="ready_to_pick",
            raw_status="ready_to_pick",
            events=[],
            mode="sandbox",
        )

    def verify_webhook(self, raw_body: bytes, headers: Mapping[str, str]) -> bool:
        return _verify_secret_or_hmac(raw_body, headers, settings.ghn_webhook_secret)

    def parse_webhook(self, payload: dict) -> ParsedShippingWebhook:
        tracking_no = str(payload.get("OrderCode") or payload.get("order_code") or payload.get("tracking_no") or "").strip()
        if not tracking_no:
            raise UnprocessableError("Thiếu mã vận đơn (OrderCode) trong webhook GHN")
        raw = str(payload.get("Status") or payload.get("status") or "").strip().lower()
        norm = GHN_STATUS_MAP.get(raw, "in_transit")
        desc = str(payload.get("Description") or payload.get("Reason") or f"GHN status: {raw}").strip()
        ts = str(payload.get("Time") or datetime.now(UTC).isoformat())
        return ParsedShippingWebhook(
            tracking_no=tracking_no,
            normalized_status=norm,
            raw_status=raw,
            description=desc,
            location=payload.get("Warehouse"),
            event_time=ts,
            cod_collected=(norm == "delivered"),
        )


# ---------------- 3. Viettel Post ----------------
VTP_STATUS_MAP: dict[str, str] = {
    "-100": "cancelled",
    "100": "ready_to_pick",
    "102": "ready_to_pick",
    "105": "picked",
    "200": "in_transit",
    "300": "in_transit",
    "400": "out_for_delivery",
    "500": "out_for_delivery",
    "501": "delivered",
    "502": "returned",
    "503": "cancelled",
    "504": "returned",
    "505": "delivery_failed",
}


class ViettelPostProvider(BaseShippingProvider):
    code = "viettelpost"
    display_name = "Viettel Post"

    async def calculate_fee(self, req: ShippingRateRequest) -> ShippingQuote:
        if settings.viettelpost_token.strip():
            payload = {
                "PRODUCT_WEIGHT": max(100, req.weight_grams),
                "PRODUCT_PRICE": int(req.order_value),
                "MONEY_COLLECTION": int(req.order_value),
                "ORDER_SERVICE_ADD": "",
                "ORDER_SERVICE": "VCN",
                "SENDER_PROVINCE": 59,  # Cần Thơ
                "RECEIVER_PROVINCE": 1,
                "PRODUCT_TYPE": "HH",
                "NATIONAL_TYPE": 1,
            }
            async with _http_client() as client:
                resp = await client.post(
                    f"{settings.viettelpost_api_url.rstrip('/')}/v2/order/getPrice",
                    json=payload,
                    headers={"Token": settings.viettelpost_token.strip()},
                )
                resp.raise_for_status()
                data = resp.json()
            if data.get("status") != 200 or not data.get("data"):
                raise UnprocessableError(data.get("message") or "Viettel Post không tính được phí")
            d = data["data"]
            fee = Decimal(str(d.get("MONEY_FEE", 0))).quantize(Decimal("0.01"))
            total = Decimal(str(d.get("MONEY_TOTAL", fee))).quantize(Decimal("0.01"))
            return ShippingQuote(
                provider=self.code,
                provider_name=self.display_name,
                service_name="Viettel Post Chuyển phát nhanh (VCN)",
                fee=fee,
                insurance_fee=max(Decimal("0.00"), total - fee),
                total_fee=total,
                estimated_days="2–3 ngày",
                mode="live",
            )

        fee = _sandbox_tariff((19000, 27500, 35500), 3800, req.weight_grams, req.province)
        ins = (
            (req.order_value * Decimal("0.005")).quantize(Decimal("1"))
            if req.order_value >= Decimal("1000000")
            else Decimal("0.00")
        )
        eta = ("1 ngày", "1–2 ngày", "2–4 ngày")[_zone_tier(req.province)]
        return ShippingQuote(
            provider=self.code,
            provider_name=self.display_name,
            service_name="Viettel Post Chuyển phát nhanh (VCN)",
            fee=fee,
            insurance_fee=ins,
            total_fee=(fee + ins).quantize(Decimal("0.01")),
            estimated_days=eta,
            mode="sandbox",
        )

    async def create_shipment(self, req: CreateShipmentRequest) -> ShipmentCreatedResult:
        if settings.viettelpost_token.strip():
            payload = {
                "ORDER_NUMBER": req.order_code,
                "SENDER_FULLNAME": settings.shipping_origin_name,
                "SENDER_ADDRESS": settings.shipping_origin_address,
                "SENDER_PHONE": settings.shipping_origin_phone,
                "RECEIVER_FULLNAME": req.receiver_name,
                "RECEIVER_ADDRESS": req.receiver_address,
                "RECEIVER_PHONE": req.receiver_phone,
                "PRODUCT_NAME": f"Dược liệu Mộc Chi Thảo ({req.order_code})",
                "PRODUCT_WEIGHT": max(100, req.weight_grams),
                "PRODUCT_PRICE": int(req.order_value),
                "MONEY_COLLECTION": int(req.cod_amount),
                "ORDER_SERVICE": "VCN",
                "ORDER_NOTE": req.note,
            }
            async with _http_client() as client:
                resp = await client.post(
                    f"{settings.viettelpost_api_url.rstrip('/')}/v2/order/createOrder",
                    json=payload,
                    headers={"Token": settings.viettelpost_token.strip()},
                )
                resp.raise_for_status()
                data = resp.json()
            if data.get("status") != 200 or not data.get("data"):
                raise UnprocessableError(data.get("message") or "Tạo vận đơn Viettel Post thất bại")
            d = data["data"]
            return ShipmentCreatedResult(
                provider=self.code,
                provider_name=self.display_name,
                tracking_no=str(d["ORDER_NUMBER"]),
                fee=Decimal(str(d.get("MONEY_TOTAL", 0))).quantize(Decimal("0.01")),
                shipping_status="ready_to_pick",
                raw_status="100",
                estimated_delivery="2–3 ngày",
                mode="live",
            )

        fee = _sandbox_tariff((19000, 27500, 35500), 3800, req.weight_grams, req.receiver_province)
        tracking_no = f"VTP{uuid.uuid4().hex[:10].upper()}"
        return ShipmentCreatedResult(
            provider=self.code,
            provider_name=self.display_name,
            tracking_no=tracking_no,
            fee=fee,
            shipping_status="ready_to_pick",
            raw_status="100",
            estimated_delivery="2–3 ngày",
            mode="sandbox",
        )

    async def track_shipment(self, tracking_no: str) -> TrackingResult:
        if settings.viettelpost_token.strip():
            async with _http_client() as client:
                resp = await client.post(
                    f"{settings.viettelpost_api_url.rstrip('/')}/v2/order/getOrderDetail",
                    json={"ORDER_NUMBER": tracking_no},
                    headers={"Token": settings.viettelpost_token.strip()},
                )
                resp.raise_for_status()
                data = resp.json()
            if data.get("status") != 200 or not data.get("data"):
                raise UnprocessableError(data.get("message") or "Không tra cứu được vận đơn Viettel Post")
            d = data["data"]
            raw = str(d.get("ORDER_STATUS", "100"))
            norm = VTP_STATUS_MAP.get(raw, "in_transit")
            return TrackingResult(
                tracking_no=tracking_no,
                provider=self.code,
                provider_name=self.display_name,
                status=norm,
                raw_status=raw,
                events=[
                    TrackingEvent(
                        status=norm,
                        raw_status=raw,
                        description=str(d.get("NOTE") or f"Viettel Post status {raw}"),
                        location=d.get("LOCALION_CURRENTLY"),
                        timestamp=str(d.get("ORDER_STATUSDATE") or datetime.now(UTC).isoformat()),
                        provider=self.code,
                    )
                ],
                mode="live",
            )

        return TrackingResult(
            tracking_no=tracking_no,
            provider=self.code,
            provider_name=self.display_name,
            status="ready_to_pick",
            raw_status="100",
            events=[],
            mode="sandbox",
        )

    def verify_webhook(self, raw_body: bytes, headers: Mapping[str, str]) -> bool:
        return _verify_secret_or_hmac(raw_body, headers, settings.viettelpost_webhook_secret)

    def parse_webhook(self, payload: dict) -> ParsedShippingWebhook:
        data = payload.get("DATA") if isinstance(payload.get("DATA"), dict) else payload
        tracking_no = str(data.get("ORDER_NUMBER") or data.get("tracking_no") or "").strip()
        if not tracking_no:
            raise UnprocessableError("Thiếu mã vận đơn (ORDER_NUMBER) trong webhook Viettel Post")
        raw = str(data.get("ORDER_STATUS") if data.get("ORDER_STATUS") is not None else "").strip()
        norm = VTP_STATUS_MAP.get(raw, "in_transit")
        desc = str(data.get("NOTE") or f"Viettel Post status {raw}").strip()
        ts = str(data.get("ORDER_STATUSDATE") or datetime.now(UTC).isoformat())
        return ParsedShippingWebhook(
            tracking_no=tracking_no,
            normalized_status=norm,
            raw_status=raw,
            description=desc,
            location=data.get("LOCALION_CURRENTLY"),
            event_time=ts,
            cod_collected=(norm == "delivered"),
        )


_PROVIDERS: dict[str, BaseShippingProvider] = {
    "ghtk": GhtkProvider(),
    "ghn": GhnProvider(),
    "viettelpost": ViettelPostProvider(),
}


def get_shipping_provider(code: str) -> BaseShippingProvider:
    key = code.strip().lower()
    provider = _PROVIDERS.get(key)
    if not provider:
        raise UnprocessableError(f"Đơn vị vận chuyển không được hỗ trợ: {code}")
    return provider


def list_shipping_providers() -> list[BaseShippingProvider]:
    return list(_PROVIDERS.values())
