from datetime import datetime, timezone

from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError, ForbiddenError, NotFoundError, UnprocessableError
from app.core.locks import USER_ADMIN, xact_lock
from app.core.rbac import ACTIONS, MODULES, ROLES
from app.core.security import hash_password
from app.modules.audit.service import write_audit
from app.modules.auth.models import AuthThrottle
from app.modules.hr import service as hr
from app.modules.users.models import Role, RolePermission, User
from app.modules.users.schemas import (
    AccountOut,
    CodeLabel,
    EmployeeOption,
    RoleMatrixOut,
    RoleOut,
    UserCreate,
    UserOut,
    UserUpdate,
)

SUPER_ADMIN = "super_admin"
MODULE_LABELS = {"ecom": "Bán hàng", "batch": "Lô sản xuất", "warehouse": "Kho",
                 "hr": "Nhân sự", "trace": "TXNG", "finance": "Tài chính"}
ACTION_LABELS = {"view": "Xem", "create": "Tạo", "update": "Sửa",
                 "delete": "Xóa", "approve": "Duyệt", "export": "Xuất Excel"}


def to_user_out(u: User) -> UserOut:
    return UserOut(id=u.id, email=u.email, full_name=u.full_name, role=u.role.code,
                   role_name=u.role.name, is_active=u.is_active)


def to_account_out(u: User, employee_id: int | None = None) -> AccountOut:
    return AccountOut(
        **to_user_out(u).model_dump(), mfa_enabled=u.mfa_enabled, last_login=u.last_login,
        employee_id=employee_id, employee_code=hr.employee_code(employee_id) if employee_id else None,
    )


async def list_users(db: AsyncSession, viewer: User) -> list[AccountOut]:
    users = (await db.scalars(select(User).order_by(User.id))).all()
    if viewer.role.code == SUPER_ADMIN:
        links = await hr.account_links(db)
        return [to_account_out(u, links.get(u.id)) for u in users]
    return [AccountOut(**to_user_out(u).model_dump()) for u in users]


async def employee_options(db: AsyncSession) -> list[EmployeeOption]:
    return [
        EmployeeOption(id=e.id, code=hr.employee_code(e.id), full_name=e.full_name, email=e.email,
                       position=e.position, user_id=e.user_id)
        for e in await hr.employee_rows(db)
    ]


async def create_user(db: AsyncSession, actor: User, body: UserCreate, ip: str | None) -> UserOut:
    await _lock_admin(db, actor)
    role = await db.scalar(select(Role).where(Role.code == body.role_code))
    if not role:
        raise UnprocessableError(f"Vai trò không tồn tại: {body.role_code}")
    # có hồ sơ thì tên hiển thị lấy từ hồ sơ; account_name chỉ là chỗ giữ tên khi gỡ liên kết
    user = User(email=body.email, account_name=body.full_name or "",
                password_hash=hash_password(body.password), role_id=role.id)
    db.add(user)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Email đã tồn tại")
    if body.employee_id is not None:
        await hr.set_account_link(db, user, body.employee_id)
        await db.refresh(user)
        user.account_name = user.full_name
    await write_audit(db, user_id=actor.id, action="create_user", entity="user", entity_id=str(user.id),
                      after={"email": user.email, "role": role.code, "employee_id": body.employee_id}, ip=ip)
    await db.commit()
    await db.refresh(user)
    return to_user_out(user)


async def _lock_admin(db: AsyncSession, actor: User) -> None:
    """Xếp hàng mọi thao tác quản trị, rồi kiểm lại người làm vẫn còn là Super Admin đang hoạt động.

    Nhờ vậy hai Super Admin không thể cùng lúc hạ quyền lẫn nhau làm hệ thống mất hết quản trị.
    """
    await xact_lock(db, USER_ADMIN)
    current = await db.scalar(
        select(User).where(User.id == actor.id).execution_options(populate_existing=True)
    )
    if not current or not current.is_active or current.role.code != SUPER_ADMIN:
        raise ForbiddenError("Chỉ Super Admin được quản lý tài khoản và phân quyền")


async def _target(db: AsyncSession, user_id: int) -> User:
    user = await db.scalar(
        select(User).where(User.id == user_id).execution_options(populate_existing=True)
    )
    if not user:
        raise NotFoundError("Không tìm thấy tài khoản")
    return user


def _account_snapshot(u: User, employee_id: int | None) -> dict:
    return {"email": u.email, "full_name": u.full_name, "role": u.role.code, "is_active": u.is_active,
            "employee_id": employee_id}


async def update_user(db: AsyncSession, actor: User, user_id: int, body: UserUpdate, ip: str | None) -> AccountOut:
    await _lock_admin(db, actor)
    user = await _target(db, user_id)
    role = None
    if body.role_code is not None and body.role_code != user.role.code:
        role = await db.scalar(select(Role).where(Role.code == body.role_code))
        if not role:
            raise UnprocessableError(f"Vai trò không tồn tại: {body.role_code}")
    if user.id == actor.id and (role is not None or body.is_active is False):
        raise UnprocessableError("Không tự đổi vai trò hay khóa tài khoản của chính mình")

    current_link = (await hr.account_links(db)).get(user.id)
    new_link = body.employee_id if "employee_id" in body.model_fields_set else current_link
    before = _account_snapshot(user, current_link)

    if body.full_name is not None and body.full_name != user.full_name:
        if new_link is not None:
            raise UnprocessableError(
                f"Tên lấy từ hồ sơ {hr.employee_code(new_link)}. Hãy sửa ở màn Nhân sự"
            )
    if new_link != current_link:
        await hr.set_account_link(db, user, new_link)
    if body.full_name is not None and new_link is None:
        user.account_name = body.full_name
    if role is not None:
        user.role = role
    if body.is_active is not None and body.is_active != user.is_active:
        user.is_active = body.is_active
        if not body.is_active:
            user.sessions_revoked_at = datetime.now(timezone.utc)  # mở lại cũng phải đăng nhập lại
    await db.flush()
    await db.refresh(user)   # tên hiển thị là cột dẫn xuất, phải đọc lại
    after = _account_snapshot(user, new_link)
    if after != before:
        await write_audit(db, user_id=actor.id, action="update_user", entity="user",
                          entity_id=str(user.id), before=before, after=after, ip=ip)
    await db.commit()
    await db.refresh(user)
    return to_account_out(user, new_link)


async def reset_password(db: AsyncSession, actor: User, user_id: int, password: str, ip: str | None) -> None:
    await _lock_admin(db, actor)
    user = await _target(db, user_id)
    if user.id == actor.id:
        raise UnprocessableError("Không đặt lại mật khẩu của chính mình ở đây")
    user.password_hash = hash_password(password)
    user.sessions_revoked_at = datetime.now(timezone.utc)
    # người quên mật khẩu thường đã bị khóa tạm: mở khóa luôn
    email = user.email.lower()
    await db.execute(delete(AuthThrottle).where(or_(
        AuthThrottle.key == f"account:{email}",
        AuthThrottle.key.startswith(f"login:{email}|", autoescape=True),
    )))
    await write_audit(db, user_id=actor.id, action="reset_user_password", entity="user",
                      entity_id=str(user.id), after={"email": user.email}, ip=ip)
    await db.commit()


async def role_matrix(db: AsyncSession) -> RoleMatrixOut:
    roles = {r.code: r for r in await db.scalars(select(Role))}
    counts = dict((await db.execute(select(User.role_id, func.count()).group_by(User.role_id))).all())
    granted: dict[int, set[str]] = {}
    for row in await db.scalars(select(RolePermission)):
        granted.setdefault(row.role_id, set()).add(f"{row.module}:{row.action}")
    every = [f"{m}:{a}" for m in MODULES for a in ACTIONS]
    out = []
    for code, _ in ROLES:
        role = roles.get(code)
        if not role:
            continue
        mine = granted.get(role.id, set())
        out.append(RoleOut(
            code=code, name=role.name, editable=code != SUPER_ADMIN, user_count=counts.get(role.id, 0),
            permissions=every if code == SUPER_ADMIN else [p for p in every if p in mine],
        ))
    return RoleMatrixOut(
        modules=[CodeLabel(code=m, label=MODULE_LABELS[m]) for m in MODULES],
        actions=[CodeLabel(code=a, label=ACTION_LABELS[a]) for a in ACTIONS],
        roles=out,
    )


async def set_role_permissions(
    db: AsyncSession, actor: User, role_code: str, permissions: list[str], ip: str | None
) -> RoleMatrixOut:
    await _lock_admin(db, actor)
    role = await db.scalar(select(Role).where(Role.code == role_code))
    if not role:
        raise NotFoundError("Không tìm thấy vai trò")
    if role.code == SUPER_ADMIN:
        raise UnprocessableError("Super Admin luôn có toàn quyền, không chỉnh được")

    valid = {f"{m}:{a}" for m in MODULES for a in ACTIONS}
    wanted = set(permissions)
    unknown = sorted(wanted - valid)
    if unknown:
        raise UnprocessableError(f"Quyền không tồn tại: {', '.join(unknown)}")
    wanted |= {f"{p.split(':')[0]}:view" for p in wanted}  # làm được thì phải xem được
    # seed lúc khởi động sẽ điền lại quyền nháp cho vai trò trống, nên không cho để trống
    if not wanted:
        raise UnprocessableError("Vai trò phải còn ít nhất một quyền. Muốn chặn hẳn một người thì khóa tài khoản")

    rows = list(await db.scalars(select(RolePermission).where(RolePermission.role_id == role.id)))
    before = sorted(f"{r.module}:{r.action}" for r in rows)
    if set(before) != wanted:
        for row in rows:
            if f"{row.module}:{row.action}" not in wanted:
                await db.delete(row)
        for code in sorted(wanted - set(before)):
            module, action = code.split(":")
            db.add(RolePermission(role_id=role.id, module=module, action=action))
        await write_audit(db, user_id=actor.id, action="update_role_permissions", entity="role",
                          entity_id=role.code, before={"permissions": before},
                          after={"permissions": sorted(wanted)}, ip=ip)
    await db.commit()
    return await role_matrix(db)


async def get_permission_codes(db: AsyncSession, user: User) -> list[str]:
    """Danh sách quyền dạng "warehouse:view". Super Admin luôn có tất cả."""
    if user.role.code == "super_admin":
        return [f"{m}:{a}" for m in MODULES for a in ACTIONS]
    rows = (await db.scalars(select(RolePermission).where(RolePermission.role_id == user.role_id))).all()
    return sorted(f"{r.module}:{r.action}" for r in rows)
