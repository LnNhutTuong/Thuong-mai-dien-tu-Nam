"""Seed vai trò, quyền, admin đầu tiên và (tuỳ chọn) tài khoản dev. Chạy lại nhiều lần vẫn an toàn."""
import asyncio

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.rbac import ACTIONS, DEV_USERS, DRAFT_MATRIX, FULL, ROLES
from app.core.security import hash_password
from app.modules.users.models import Role, RolePermission, User


async def seed_roles(db: AsyncSession) -> None:
    for code, name in ROLES:
        if not await db.scalar(select(Role.id).where(Role.code == code)):
            db.add(Role(code=code, name=name))
    await db.flush()


async def seed_permissions(db: AsyncSession) -> None:
    """Chỉ điền quyền nháp cho vai trò CHƯA có dòng quyền nào, để chỉnh tay trong DB không bị ghi đè."""
    for code, modules in DRAFT_MATRIX.items():
        role = await db.scalar(select(Role).where(Role.code == code))
        has_any = await db.scalar(select(func.count(RolePermission.id)).where(RolePermission.role_id == role.id))
        if has_any:
            continue
        for module, level in modules.items():
            actions = ACTIONS if level == FULL else ["view"]
            for action in actions:
                db.add(RolePermission(role_id=role.id, module=module, action=action))
    await db.flush()


async def seed_user(db: AsyncSession, email: str, full_name: str, password: str, role_code: str) -> None:
    if await db.scalar(select(User.id).where(User.email == email)):
        return
    role = await db.scalar(select(Role).where(Role.code == role_code))
    db.add(User(email=email, full_name=full_name, password_hash=hash_password(password), role_id=role.id))
    await db.flush()


async def seed_admin(db: AsyncSession, email: str, password: str) -> None:
    await seed_user(db, email, "Super Admin", password, "super_admin")


async def seed_dev_users(db: AsyncSession, password: str) -> None:
    for email, full_name, role_code in DEV_USERS:
        await seed_user(db, email, full_name, password, role_code)


async def main() -> None:
    async with SessionLocal() as db:
        await seed_roles(db)
        await seed_permissions(db)
        await seed_admin(db, settings.first_admin_email, settings.first_admin_password)
        if settings.seed_dev_users:
            await seed_dev_users(db, settings.dev_user_password)
        await db.commit()
    print("Seed xong.")


if __name__ == "__main__":
    asyncio.run(main())
