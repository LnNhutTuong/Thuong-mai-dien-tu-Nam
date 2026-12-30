"""Đọc nhật ký kiểm toán (FR-ERP-25). Chỉ đọc: ghi nhật ký vẫn nằm ở service.py."""
from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import VN
from app.core.errors import UnprocessableError
from app.modules.audit import labels
from app.modules.audit.models import AuditLog
from app.modules.audit.schemas import (
    ActionOption,
    ActorOption,
    AuditFilters,
    AuditItem,
    AuditPage,
    ChainCheck,
)
from app.modules.audit.service import GENESIS, compute_hash
from app.modules.users.models import User

SECRET_KEYS = ("password", "secret", "token")
CHUNK = 500


def _masked(value):
    """Phòng khi có chỗ ghi nhầm mật khẩu hay khóa vào nhật ký: không trả ra màn hình."""
    if isinstance(value, dict):
        return {k: "***" if any(s in str(k).lower() for s in SECRET_KEYS) else _masked(v)
                for k, v in value.items()}
    if isinstance(value, list):
        return [_masked(v) for v in value]
    return value


def _start_of_day(day: date) -> datetime:
    """0 giờ Việt Nam của ngày đó, đổi sang UTC như cách lưu."""
    return datetime.combine(day, time.min, tzinfo=VN).astimezone(timezone.utc)


def _utc(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


async def list_logs(
    db: AsyncSession, *, date_from: date | None, date_to: date | None,
    user_id: int | None, action: str | None, page: int, page_size: int,
) -> AuditPage:
    if date_from and date_to and date_to < date_from:
        raise UnprocessableError("Ngày kết thúc phải từ ngày bắt đầu trở đi")
    where = []
    if date_from:
        where.append(AuditLog.created_at >= _start_of_day(date_from))
    if date_to:
        where.append(AuditLog.created_at < _start_of_day(date_to + timedelta(days=1)))
    if user_id:
        where.append(AuditLog.user_id == user_id)
    if action:
        where.append(AuditLog.action == action)

    total = await db.scalar(select(func.count()).select_from(AuditLog).where(*where))
    rows = await db.execute(
        select(AuditLog, User.full_name, User.email)
        .outerjoin(User, User.id == AuditLog.user_id)
        .where(*where)
        .order_by(AuditLog.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    items = [
        AuditItem(
            id=r.id, created_at=_utc(r.created_at), user_id=r.user_id, user_name=name, user_email=email,
            action=r.action, action_label=labels.ACTIONS.get(r.action, r.action),
            entity=r.entity, entity_label=labels.ENTITIES.get(r.entity, r.entity),
            entity_id=r.entity_id, ip=r.ip, before=_masked(r.before), after=_masked(r.after),
        )
        for r, name, email in rows.all()
    ]
    return AuditPage(items=items, total=total or 0, page=page, page_size=page_size)


async def filters(db: AsyncSession) -> AuditFilters:
    actors = await db.scalars(
        select(User).where(User.id.in_(select(AuditLog.user_id).distinct()))
    )
    codes = await db.scalars(select(AuditLog.action).distinct())
    return AuditFilters(
        actors=sorted((ActorOption(id=u.id, name=u.full_name, email=u.email) for u in actors),
                      key=lambda a: a.name.lower()),
        actions=sorted((ActionOption(code=c, label=labels.ACTIONS.get(c, c)) for c in codes),
                       key=lambda a: a.label.lower()),
    )


async def check_chain(db: AsyncSession) -> ChainCheck:
    """Tính lại chuỗi băm từ dòng đầu. Đọc theo từng đợt để không nạp cả bảng vào bộ nhớ."""
    prev, last_id, checked, broken = GENESIS, 0, 0, None
    while broken is None:
        table = AuditLog.__table__   # lấy dòng thô, không giữ đối tượng ORM trong phiên
        rows = (await db.execute(
            select(table).where(table.c.id > last_id).order_by(table.c.id).limit(CHUNK)
        )).all()
        if not rows:
            break
        for r in rows:
            expected = compute_hash(
                prev, user_id=r.user_id, action=r.action, entity=r.entity, entity_id=r.entity_id,
                before=r.before, after=r.after, ip=r.ip, created_at=r.created_at,
            )
            if r.prev_hash != prev or r.hash != expected:
                broken = r.id
                break
            prev, last_id, checked = r.hash, r.id, checked + 1
    return ChainCheck(ok=broken is None, checked=checked, broken_id=broken,
                      checked_at=datetime.now(timezone.utc))
