"""TOTP chuẩn RFC 6238 (SHA-1, 6 chữ số, chu kỳ 30 giây), tương thích Google Authenticator / Authy."""
import base64
import hashlib
import hmac
import secrets
import struct
import time
from urllib.parse import quote


def generate_totp_secret(nbytes: int = 20) -> str:
    """Sinh khóa bí mật Base32 (160-bit, không padding '=')."""
    return base64.b32encode(secrets.token_bytes(nbytes)).decode("ascii").rstrip("=")


def _normalize_secret(secret: str) -> bytes:
    cleaned = secret.strip().replace(" ", "").upper()
    pad = (-len(cleaned)) % 8
    return base64.b32decode(cleaned + ("=" * pad), casefold=True)


def hotp(secret: str, counter: int, digits: int = 6) -> str:
    key = _normalize_secret(secret)
    msg = struct.pack(">Q", counter)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code_int = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return str(code_int % (10**digits)).zfill(digits)


def current_totp(secret: str, for_time: float | None = None, step: int = 30) -> str:
    ts = time.time() if for_time is None else for_time
    return hotp(secret, int(ts // step))


def verify_totp(secret: str, code: str, window: int = 1, step: int = 30) -> bool:
    normalized = code.strip().replace(" ", "")
    if len(normalized) != 6 or not normalized.isdigit():
        return False
    counter = int(time.time() // step)
    return any(
        hmac.compare_digest(hotp(secret, counter + offset), normalized)
        for offset in range(-window, window + 1)
    )


def build_otpauth_uri(secret: str, email: str, issuer: str = "Mekong Green AI ERP") -> str:
    label = quote(f"{issuer}:{email}")
    iss = quote(issuer)
    return f"otpauth://totp/{label}?secret={secret}&issuer={iss}&algorithm=SHA1&digits=6&period=30"
