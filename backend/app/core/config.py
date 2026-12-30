import json
from typing import Annotated

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(".env", "../.env"), extra="ignore")

    database_url: str
    secret_key: str = Field(min_length=32)
    access_token_minutes: int
    refresh_token_days: int
    cookie_secure: bool
    cors_origins: Annotated[list[str], NoDecode]
    first_admin_email: str
    first_admin_password: str = Field(min_length=8)
    seed_dev_users: bool
    dev_user_password: str

    # --- Bảo mật đăng nhập (FR-ERP-19, SRS 5.4) ---
    login_max_failures: int = Field(default=5, ge=1)  # sai N lần thì khóa tạm
    login_max_failures_per_account: int = Field(default=30, ge=1)  # cộng dồn mọi IP
    login_lock_minutes: int = Field(default=15, ge=1)
    enforce_admin_2fa: bool = True  # Super Admin & Kế toán bắt buộc bật 2FA

    # --- Kho ảnh chuẩn S3 (P2, FR-ERP-05). Mặc định trỏ vào MinIO trong docker-compose.yml.
    # Đổi sang AWS S3 / R2... chỉ cần đặt các biến S3_* trong .env ---
    s3_endpoint: str = "minio:9000"  # không kèm http://
    s3_access_key: str = ""  # để trống -> dùng tài khoản của MinIO bên dưới
    s3_secret_key: str = ""
    s3_bucket: str = "mgai-batch-photos"
    s3_region: str = ""  # để trống -> tự dò; R2 dùng "auto"
    s3_secure: bool = False  # True khi kho ảnh chạy HTTPS (dịch vụ cloud)
    minio_root_user: str = "mgai"
    minio_root_password: str = "mgai-minio-dev"  # đổi khi chạy thật

    # --- IoT bridge (T05): ThingsBoard SCADA + Redis cache ---
    # Mọi biến bên dưới đều có mặc định an toàn: không cấu hình thì iot_bridge tự trả
    # "unavailable" thay vì làm sập Storefront.
    thingsboard_url: str = ""  # vd: https://thingsboard.mekonggreenai.vn
    thingsboard_token: str = ""  # JWT dài hạn của tài khoản đọc telemetry (ưu tiên hơn user/pass)
    thingsboard_username: str = ""  # hoặc dùng credentials, service tự login và làm mới JWT
    thingsboard_password: str = ""
    thingsboard_device_id: str = ""  # UUID thiết bị/Asset tổng hợp telemetry nhà nấm
    thingsboard_target_device_id: str = ""  # thiết bị nhận ngưỡng môi trường; để trống thì giả lập
    thingsboard_timeout_seconds: float = Field(default=5.0, gt=0, le=30)
    redis_url: str = ""  # vd: redis://redis:6379/0 ; để trống -> cache trong bộ nhớ tiến trình
    iot_cache_ttl_seconds: int = Field(default=45, ge=30, le=60)  # SRS: cache ticker 30–60s
    # FR-ERP-17: khóa ThingsBoard / camera AI gửi kèm khi báo cảnh báo. Để trống -> không nhận
    iot_webhook_key: str = ""
    trace_base_url: str = "https://trace.mekonggreenai.vn"  # URL TXNG (Dự án 3)
    # FR-ERP-09: gửi lô thành phẩm và mã thùng sang Dự án 3. Để trống URL -> chưa gửi
    trace_sync_url: str = ""
    trace_sync_token: str = ""
    # FR-ERP-22: gửi hồ sơ lô sản xuất đã chốt sang Dự án 3. Để trống -> giả lập, không gửi đi đâu
    trace_batch_sync_url: str = ""
    # Khóa Dự án 3 gửi kèm khi báo trạng thái NBC-Trace. Để trống -> không nhận
    trace_webhook_key: str = ""
    # Mã doanh nghiệp GS1 (7-10 số, VN bắt đầu bằng 893). Để trống -> sinh mã thùng thử nghiệm
    sscc_company_prefix: str = ""
    # FR-ERP-10: phải quét mã hộp/thùng đủ các lô của đơn thì mới xuất kho được (false để tắt chốt)
    require_ship_scan: bool = True
    # FR-ERP-10: phải lập phiếu xuất kho rồi mới xuất được đơn (false để tắt chốt)
    require_issue_note: bool = True
    cart_reservation_minutes: int = Field(default=15, ge=1, le=120)  # FR-EC-05: giữ chỗ tồn kho 15 phút

    # --- Thanh toán đa kênh (T08): VietQR / VNPay / MoMo ---
    vietqr_bank_bin: str = "970436"  # Vietcombank BIN (NAPAS 247)
    vietqr_bank_code: str = "VCB"
    vietqr_account_no: str = "0123456789"
    vietqr_account_name: str = "CONG TY TNHH MOC CHI THAO"
    vietqr_webhook_secret: str = "dev-vietqr-webhook-secret-2026"

    vnpay_tmn_code: str = "MCTDEMO1"
    vnpay_hash_secret: str = "dev-vnpay-hmac-sha512-secret-key-2026"
    vnpay_payment_url: str = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html"
    vnpay_return_url: str = "http://localhost:3000/shop/checkout/result"

    momo_partner_code: str = "MCTMOMO"
    momo_access_key: str = "dev-momo-access-key"
    momo_secret_key: str = "dev-momo-hmac-sha256-secret-key-2026"
    momo_endpoint_url: str = "https://test-payment.momo.vn/v2/gateway/api/create"
    momo_redirect_url: str = "http://localhost:3000/shop/checkout/result"
    momo_ipn_url: str = "http://localhost:8000/api/v1/ecom/payments/webhooks/momo"

    # --- Vận chuyển 3PL (T09): GHTK / GHN / Viettel Post ---
    # Để trống token -> chạy chế độ ước tính/sandbox cục bộ an toàn; cấu hình token trong .env -> gọi API thật
    shipping_origin_province: str = "Cần Thơ"
    shipping_origin_district: str = "Ninh Kiều"
    shipping_origin_address: str = "Khu Nông nghiệp Công nghệ cao, Ninh Kiều, Cần Thơ"
    shipping_origin_phone: str = "0901234567"
    shipping_origin_name: str = "Mộc Chi Thảo - Mekong Green AI"
    shipping_timeout_seconds: float = Field(default=8.0, gt=0, le=30)

    ghtk_api_url: str = "https://services.giaohangtietkiem.vn"
    ghtk_api_token: str = ""
    ghtk_webhook_secret: str = "dev-ghtk-webhook-secret-2026"

    ghn_api_url: str = "https://online-gateway.ghn.vn/shiip/public-api"
    ghn_api_token: str = ""
    ghn_shop_id: str = ""
    ghn_webhook_secret: str = "dev-ghn-webhook-secret-2026"

    viettelpost_api_url: str = "https://partner.viettelpost.vn"
    viettelpost_token: str = ""
    viettelpost_webhook_secret: str = "dev-vtp-webhook-secret-2026"

    # --- Tài khoản Khách hàng & Tích điểm (T11) ---
    customer_access_token_minutes: int = Field(default=60 * 24 * 7, ge=15)  # 7 ngày
    otp_ttl_seconds: int = Field(default=300, ge=60, le=900)  # OTP hiệu lực 5 phút trên Redis
    otp_dev_echo: bool = True  # Bật trả mã OTP test ở môi trường dev; tắt (false) trên production
    google_oauth_client_id: str = ""
    zalo_app_id: str = ""
    zalo_app_secret: str = ""
    trace_webhook_secret: str = "dev-trace-qr-secret-2026"  # Secret nhận sự kiện quét QR từ Dự án 3

    @field_validator("sscc_company_prefix")
    @classmethod
    def _check_sscc_prefix(cls, v):
        v = v.strip()
        if v and not (v.isascii() and v.isdigit() and 7 <= len(v) <= 10):
            raise ValueError("SSCC_COMPANY_PREFIX phải là 7-10 chữ số")
        return v

    @field_validator("require_ship_scan", "require_issue_note", mode="before")
    @classmethod
    def _blank_gate_is_on(cls, v):
        return True if isinstance(v, str) and not v.strip() else v

    @field_validator("trace_base_url", mode="before")
    @classmethod
    def _default_trace_base_url(cls, v):
        # .env.example để trống -> dùng URL TXNG mặc định thay vì chuỗi rỗng
        if v is None or (isinstance(v, str) and not v.strip()):
            return "https://trace.mekonggreenai.vn"
        return v

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _parse_cors(cls, v):
        if isinstance(v, str):
            v = v.strip()
            if v.startswith("["):
                return json.loads(v)
            items = [x.strip() for x in v.split(",") if x.strip()]
            if items:
                return items
        if isinstance(v, list) and v:
            return v
        raise ValueError("CORS_ORIGINS không được để trống")


settings = Settings()