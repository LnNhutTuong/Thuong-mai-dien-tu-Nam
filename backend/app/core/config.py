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

    # --- IoT bridge (T05): ThingsBoard SCADA + Redis cache ---
    # Mọi biến bên dưới đều có mặc định an toàn: không cấu hình thì iot_bridge tự trả
    # "unavailable" thay vì làm sập Storefront.
    thingsboard_url: str = ""  # vd: https://thingsboard.mekonggreenai.vn
    thingsboard_token: str = ""  # JWT dài hạn của tài khoản đọc telemetry (ưu tiên hơn user/pass)
    thingsboard_username: str = ""  # hoặc dùng credentials, service tự login và làm mới JWT
    thingsboard_password: str = ""
    thingsboard_device_id: str = ""  # UUID thiết bị/Asset tổng hợp telemetry nhà nấm
    thingsboard_timeout_seconds: float = Field(default=5.0, gt=0, le=30)
    redis_url: str = ""  # vd: redis://redis:6379/0 ; để trống -> cache trong bộ nhớ tiến trình
    iot_cache_ttl_seconds: int = Field(default=45, ge=30, le=60)  # SRS: cache ticker 30–60s
    trace_base_url: str = "https://trace.mekonggreenai.vn"  # URL TXNG (Dự án 3)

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