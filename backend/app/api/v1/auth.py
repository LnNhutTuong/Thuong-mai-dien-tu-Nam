from datetime import datetime, timezone

import jwt
from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.security import create_access_token, create_refresh_token, decode_token, verify_password
from app.models import User
from app.schemas import LoginIn, TokenOut, UserOut
from app.services_audit import write_audit

router = APIRouter(prefix="/auth", tags=["auth"])
COOKIE = "refresh_token"


def user_out(u: User) -> UserOut:
    return UserOut(id=u.id, email=u.email, full_name=u.full_name, role=u.role.code, is_active=u.is_active)


@router.post("/login", response_model=TokenOut)
async def login(body: LoginIn, request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    user = await db.scalar(select(User).where(User.email == body.email))
    ip = request.client.host if request.client else None
    if not user or not user.is_active or not verify_password(body.password, user.password_hash):
        await write_audit(db, user_id=user.id if user else None, action="login_failed",
                          entity="user", entity_id=body.email, ip=ip)
        await db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sai email hoặc mật khẩu")
    user.last_login = datetime.now(timezone.utc)
    await write_audit(db, user_id=user.id, action="login", entity="user", entity_id=str(user.id), ip=ip)
    await db.commit()
    response.set_cookie(
        COOKIE, create_refresh_token(user.id), httponly=True, samesite="lax",
        secure=settings.cookie_secure, max_age=settings.refresh_token_days * 86400, path="/api/v1/auth",
    )
    return TokenOut(access_token=create_access_token(user.id))


@router.post("/refresh", response_model=TokenOut)
async def refresh(refresh_token: str | None = Cookie(default=None), db: AsyncSession = Depends(get_db)):
    err = HTTPException(status.HTTP_401_UNAUTHORIZED, "Phiên đăng nhập đã hết hạn")
    if not refresh_token:
        raise err
    try:
        payload = decode_token(refresh_token)
    except jwt.PyJWTError:
        raise err
    if payload.get("type") != "refresh":
        raise err
    user = await db.scalar(select(User).where(User.id == int(payload["sub"])))
    if not user or not user.is_active:
        raise err
    return TokenOut(access_token=create_access_token(user.id))


@router.post("/logout", status_code=204)
async def logout(response: Response):
    response.delete_cookie(COOKIE, path="/api/v1/auth")


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)):
    return user_out(user)
