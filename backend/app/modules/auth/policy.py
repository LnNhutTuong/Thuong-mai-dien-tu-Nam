"""Vai trò nào bắt buộc 2FA (SRS 5.4: Super Admin & Kế toán)."""
from app.core.config import settings
from app.core.security import mfa_fingerprint
from app.modules.users.models import User

MFA_REQUIRED_ROLES = frozenset({"super_admin", "accountant_qc"})


def mfa_required_for_role(user: User) -> bool:
    return settings.enforce_admin_2fa and user.role.code in MFA_REQUIRED_ROLES


def mfa_setup_required(user: User) -> bool:
    return mfa_required_for_role(user) and not (user.mfa_enabled and user.mfa_secret)


def session_passed_mfa(user: User, payload: dict) -> bool:
    """Tài khoản đang bật 2FA thì token phải được cấp sau khi nhập OTP của đúng khóa đó."""
    if not (user.mfa_enabled and user.mfa_secret):
        return True
    return payload.get("mfa") == mfa_fingerprint(user.mfa_secret)
