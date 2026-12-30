import hashlib
import hmac
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

from app.core.config import settings

_ph = PasswordHasher()  # Argon2id (SRS 5.4)
ALGO = "HS256"


def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    try:
        return _ph.verify(hashed, password)
    except VerifyMismatchError:
        return False


def mfa_fingerprint(mfa_secret: str) -> str:
    """Dấu của khóa 2FA ghi trong token: đổi khóa 2FA thì mọi phiên cũ mất hiệu lực."""
    return hmac.new(settings.secret_key.encode(), mfa_secret.encode(), hashlib.sha256).hexdigest()[:16]


def create_token(user_id: int, token_type: str, expires: timedelta, mfa: str | None = None) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        # iat có phần lẻ giây để so đúng với mốc thu hồi phiên
        "sub": str(user_id), "type": token_type, "iat": now.timestamp(), "exp": now + expires,
        "jti": uuid.uuid4().hex,  # mỗi token một mã riêng để thu hồi được
    }
    if mfa:
        payload["mfa"] = mfa  # phiên này đã qua bước OTP
    return jwt.encode(payload, settings.secret_key, algorithm=ALGO)


def create_access_token(user_id: int, mfa: str | None = None) -> str:
    return create_token(user_id, "access", timedelta(minutes=settings.access_token_minutes), mfa)


def create_refresh_token(user_id: int, mfa: str | None = None) -> str:
    return create_token(user_id, "refresh", timedelta(days=settings.refresh_token_days), mfa)


def create_mfa_token(user_id: int) -> str:
    return create_token(user_id, "mfa", timedelta(minutes=5))


def create_customer_access_token(customer_id: int) -> str:
    """JWT riêng cho Khách hàng Storefront (type='customer_access' — tách biệt hoàn toàn với Admin RBAC)."""
    return create_token(
        customer_id,
        "customer_access",
        timedelta(minutes=settings.customer_access_token_minutes),
    )


def decode_token(token: str) -> dict:
    return jwt.decode(token, settings.secret_key, algorithms=[ALGO])
