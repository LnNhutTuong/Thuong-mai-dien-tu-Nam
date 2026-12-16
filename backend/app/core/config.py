from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://mgai:mgai@db:5432/mgai_erp"
    secret_key: str = "dev-only-change-me-doi-truoc-khi-deploy-0123456789"
    access_token_minutes: int = 15      # SRS 5.4: JWT Access 15 phut
    refresh_token_days: int = 7
    cookie_secure: bool = False         # bat true khi chay HTTPS (Cloudflare)
    cors_origins: list[str] = ["http://localhost:3000"]
    first_admin_email: str = "admin@mekonggreenai.vn"
    first_admin_password: str = "ChangeMe12345"
    # Chỉ dùng khi phát triển: tạo sẵn 5 tài khoản, mỗi vai trò còn lại một cái
    seed_dev_users: bool = False
    dev_user_password: str = "Dev@12345678"


settings = Settings()
