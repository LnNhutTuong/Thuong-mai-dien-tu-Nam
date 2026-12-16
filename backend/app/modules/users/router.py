from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.request import client_ip
from app.modules.auth.deps import require_permission
from app.modules.users import service
from app.modules.users.models import User
from app.modules.users.schemas import UserCreate, UserOut

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=list[UserOut])
async def list_users(_: User = Depends(require_permission("hr", "view")), db: AsyncSession = Depends(get_db)):
    return await service.list_users(db)


@router.post("", response_model=UserOut, status_code=201)
async def create_user(
    body: UserCreate, request: Request,
    actor: User = Depends(require_permission("hr", "create")), db: AsyncSession = Depends(get_db),
):
    return await service.create_user(db, actor, body, client_ip(request))
