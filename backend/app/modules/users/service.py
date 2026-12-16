from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError, UnprocessableError
from app.core.rbac import ACTIONS, MODULES
from app.core.security import hash_password
from app.modules.audit.service import write_audit
from app.modules.users.models import Role, RolePermission, User
from app.modules.users.schemas import UserCreate, UserOut


def to_user_out(u: User) -> UserOut:
    return UserOut(id=u.id, email=u.email, full_name=u.full_name, role=u.role.code,
                   role_name=u.role.name, is_active=u.is_active)


async def list_users(db: AsyncSession) -> list[UserOut]:
    return [to_user_out(u) for u in (await db.scalars(select(User).order_by(User.id))).all()]


async def create_user(db: AsyncSession, actor: User, body: UserCreate, ip: str | None) -> UserOut:
    role = await db.scalar(select(Role).where(Role.code == body.role_code))
    if not role:
        raise UnprocessableError(f"Vai trò không tồn tại: {body.role_code}")
    user = User(email=body.email, full_name=body.full_name,
                password_hash=hash_password(body.password), role_id=role.id)
    db.add(user)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Email đã tồn tại")
    await write_audit(db, user_id=actor.id, action="create_user", entity="user", entity_id=str(user.id),
                      after={"email": user.email, "role": role.code}, ip=ip)
    await db.commit()
    await db.refresh(user)
    return to_user_out(user)


async def get_permission_codes(db: AsyncSession, user: User) -> list[str]:
    """Danh sách quyền dạng "warehouse:view". Super Admin luôn có tất cả."""
    if user.role.code == "super_admin":
        return [f"{m}:{a}" for m in MODULES for a in ACTIONS]
    rows = (await db.scalars(select(RolePermission).where(RolePermission.role_id == user.role_id))).all()
    return sorted(f"{r.module}:{r.action}" for r in rows)
