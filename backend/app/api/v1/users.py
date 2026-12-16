from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_permission
from app.api.v1.auth import user_out
from app.core.database import get_db
from app.core.security import hash_password
from app.models import Role, User
from app.schemas import UserCreate, UserOut
from app.services_audit import write_audit

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=list[UserOut])
async def list_users(_: User = Depends(require_permission("hr", "view")), db: AsyncSession = Depends(get_db)):
    return [user_out(u) for u in (await db.scalars(select(User).order_by(User.id))).all()]


@router.post("", response_model=UserOut, status_code=201)
async def create_user(
    body: UserCreate, request: Request,
    actor: User = Depends(require_permission("hr", "create")), db: AsyncSession = Depends(get_db),
):
    role = await db.scalar(select(Role).where(Role.code == body.role_code))
    if not role:
        raise HTTPException(422, f"Vai trò không tồn tại: {body.role_code}")
    user = User(email=body.email, full_name=body.full_name,
                password_hash=hash_password(body.password), role_id=role.id)
    db.add(user)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, "Email đã tồn tại")
    await write_audit(db, user_id=actor.id, action="create_user", entity="user", entity_id=str(user.id),
                      after={"email": user.email, "role": role.code},
                      ip=request.client.host if request.client else None)
    await db.commit()
    await db.refresh(user)
    return user_out(user)
