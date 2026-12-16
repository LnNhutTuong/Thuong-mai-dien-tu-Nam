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