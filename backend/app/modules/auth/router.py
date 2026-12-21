from fastapi import APIRouter, Cookie, Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.request import client_ip
from app.modules.auth import service
from app.modules.auth.deps import get_current_user
from app.modules.auth.schemas import LoginIn, MeOut, TokenOut
from app.modules.users.models import User

router = APIRouter(prefix="/auth", tags=["auth"])
COOKIE = "refresh_token"


@router.post("/login", response_model=TokenOut)
async def login(body: LoginIn, request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    access, refresh = await service.login(db, body.email, body.password, client_ip(request))
    response.delete_cookie(COOKIE, path="/api/v1/auth")
    response.set_cookie(
        COOKIE, refresh, httponly=True, samesite="lax", secure=settings.cookie_secure,
        max_age=settings.refresh_token_days * 86400, path="/",
    )
    return TokenOut(access_token=access)


@router.post("/refresh", response_model=TokenOut)
async def refresh(
    response: Response,
    refresh_token: str | None = Cookie(default=None),
    db: AsyncSession = Depends(get_db),
):
    access = await service.refresh_access_token(db, refresh_token)
    if refresh_token:
        response.delete_cookie(COOKIE, path="/api/v1/auth")
        response.set_cookie(
            COOKIE, refresh_token, httponly=True, samesite="lax", secure=settings.cookie_secure,
            max_age=settings.refresh_token_days * 86400, path="/",
        )
    return TokenOut(access_token=access)


@router.post("/logout", status_code=204)
async def logout(response: Response):
    response.delete_cookie(COOKIE, path="/")
    response.delete_cookie(COOKIE, path="/api/v1/auth")


@router.get("/me", response_model=MeOut)
async def me(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await service.build_me(db, user)
