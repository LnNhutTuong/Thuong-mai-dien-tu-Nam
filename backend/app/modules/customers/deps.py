"""Dependency xác thực JWT riêng cho Khách hàng Storefront (tách biệt với Admin RBAC)."""
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import UnauthorizedError
from app.core.security import decode_token
from app.modules.customers.models import Customer

customer_bearer = HTTPBearer(auto_error=False)


async def get_current_customer(
    creds: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
    db: AsyncSession = Depends(get_db),
) -> Customer:
    msg = "Vui lòng đăng nhập tài khoản khách hàng để tiếp tục"
    if not creds:
        raise UnauthorizedError(msg)
    try:
        payload = decode_token(creds.credentials)
    except jwt.PyJWTError:
        raise UnauthorizedError(msg)
    if payload.get("type") != "customer_access":
        raise UnauthorizedError(msg)
    customer = await db.scalar(select(Customer).where(Customer.id == int(payload["sub"])))
    if not customer or not customer.is_active:
        raise UnauthorizedError(msg)
    return customer


async def get_optional_customer(
    creds: HTTPAuthorizationCredentials | None = Depends(customer_bearer),
    db: AsyncSession = Depends(get_db),
) -> Customer | None:
    """Trả về Customer nếu gửi Bearer token type='customer_access' hợp lệ, ngược lại trả None."""
    if not creds:
        return None
    try:
        payload = decode_token(creds.credentials)
    except jwt.PyJWTError:
        return None
    if payload.get("type") != "customer_access":
        return None
    customer = await db.scalar(select(Customer).where(Customer.id == int(payload["sub"])))
    if not customer or not customer.is_active:
        return None
    return customer
