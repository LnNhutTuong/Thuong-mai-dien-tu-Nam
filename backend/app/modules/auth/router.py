from fastapi import APIRouter, Cookie, Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.request import client_ip
from app.modules.auth import service
from app.modules.auth.deps import get_authenticated_user
from app.modules.auth.schemas import (
    LoginIn,
    MeOut,
    MfaCodeIn,
    MfaDisableIn,
    MfaLoginIn,
    MfaSetupOut,
    TokenOut,
)
from app.modules.users.models import User

router = APIRouter(prefix="/auth", tags=["auth"])
COOKIE = "refresh_token"


def _set_refresh_cookie(response: Response, refresh: str) -> None:
    response.delete_cookie(COOKIE, path="/api/v1/auth")
    response.set_cookie(
        COOKIE,
        refresh,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        max_age=settings.refresh_token_days * 86400,
        path="/",
    )


@router.post("/login", response_model=TokenOut)
async def login(body: LoginIn, request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    access, refresh, mfa_token = await service.login(db, body.email, body.password, client_ip(request))
    if mfa_token:
        return TokenOut(mfa_required=True, mfa_token=mfa_token)
    assert access and refresh
    _set_refresh_cookie(response, refresh)
    return TokenOut(access_token=access)


@router.post("/mfa/verify-login", response_model=TokenOut)
async def verify_mfa_login(
    body: MfaLoginIn, request: Request, response: Response, db: AsyncSession = Depends(get_db)
):
    access, refresh = await service.verify_mfa_login(db, body.mfa_token, body.code, client_ip(request))
    _set_refresh_cookie(response, refresh)
    return TokenOut(access_token=access)


@router.post("/refresh", response_model=TokenOut)
async def refresh(
    response: Response,
    refresh_token: str | None = Cookie(default=None),
    db: AsyncSession = Depends(get_db),
):
    access = await service.refresh_access_token(db, refresh_token)
    if refresh_token:
        _set_refresh_cookie(response, refresh_token)
    return TokenOut(access_token=access)


@router.post("/logout", status_code=204)
async def logout(
    response: Response,
    refresh_token: str | None = Cookie(default=None),
    db: AsyncSession = Depends(get_db),
):
    await service.logout(db, refresh_token)
    response.delete_cookie(COOKIE, path="/")
    response.delete_cookie(COOKIE, path="/api/v1/auth")


@router.get("/me", response_model=MeOut)
async def me(user: User = Depends(get_authenticated_user), db: AsyncSession = Depends(get_db)):
    return await service.build_me(db, user)


@router.post("/mfa/setup", response_model=MfaSetupOut)
async def setup_mfa(user: User = Depends(get_authenticated_user), db: AsyncSession = Depends(get_db)):
    return await service.setup_mfa(db, user)


@router.post("/mfa/enable", response_model=MeOut)
async def enable_mfa(
    body: MfaCodeIn,
    request: Request,
    response: Response,
    user: User = Depends(get_authenticated_user),
    db: AsyncSession = Depends(get_db),
):
    me_out, refresh_token = await service.enable_mfa(db, user, body.code, client_ip(request))
    _set_refresh_cookie(response, refresh_token)
    return me_out


@router.post("/mfa/disable", response_model=MeOut)
async def disable_mfa(
    body: MfaDisableIn,
    request: Request,
    user: User = Depends(get_authenticated_user),
    db: AsyncSession = Depends(get_db),
):
    return await service.disable_mfa(db, user, body.password, body.code, client_ip(request))
