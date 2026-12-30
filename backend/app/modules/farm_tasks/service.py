"""Giao việc tự động từ cảnh báo IoT (FR-ERP-17): tạo phiếu, chọn KTV đang trực, tính hạn xử lý."""
import hmac
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import VN
from app.core.config import settings
from app.core.errors import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    ServiceUnavailableError,
    UnauthorizedError,
    UnprocessableError,
)
from app.core.locks import FARM_TASK, xact_lock
from app.modules.attendance.models import AttendanceRecord, ShiftAssignment
from app.modules.audit.service import write_audit
from app.modules.auth.deps import has_permission
from app.modules.farm_tasks.models import FarmTask
from app.modules.farm_tasks.schemas import (
    AlertIn,
    AlertResult,
    AssigneeOut,
    TaskListOut,
    TaskOut,
)
from app.modules.hr.models import Employee
from app.modules.hr.service import OWN_PROFILE_ONLY_ROLES
from app.modules.users.models import User

# Đặc tả chỉ ghi "kèm SLA xử lý", hai mức này là tạm đặt, chờ mentor xác nhận
SLA = {"urgent": timedelta(minutes=30), "normal": timedelta(hours=2)}
# Mốc theo "Quy tắc Không Cứu Vãn" nên mặc định là khẩn
URGENT_BY_DEFAULT = {"mold_detected"}
ON_DUTY_POSITION = "farm_technician"
# Ma trận đặc tả ghi Quản lý Trại phụ trách "Ca/KPI"
MANAGER_ROLES = {"farm_manager"}
ACTIVE = ("open", "in_progress")
PRESENT_WITHIN = timedelta(hours=16)   # chấm vào lâu hơn mức này coi như quên chấm ra
HISTORY_DAYS = 30
HISTORY_LIMIT = 100


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: datetime | None) -> datetime | None:
    if value is None or value.tzinfo:
        return value
    return value.replace(tzinfo=timezone.utc)   # SQLite trả giờ không kèm múi


async def can_manage(db: AsyncSession, user: User) -> bool:
    return user.role.code in MANAGER_ROLES or await has_permission(db, user, "hr", "update")


def check_webhook_key(key: str | None) -> None:
    expected = settings.iot_webhook_key
    if not expected:
        raise ServiceUnavailableError("Chưa cấu hình IOT_WEBHOOK_KEY nên chưa nhận cảnh báo")
    if not key or not hmac.compare_digest(key.encode(), expected.encode()):
        raise UnauthorizedError("Khóa gửi cảnh báo không đúng")


def _task_out(t: FarmTask) -> TaskOut:
    return TaskOut(
        id=t.id, code=t.code, source=t.source, alert_type=t.alert_type, severity=t.severity,
        location=t.location, value=t.value, unit=t.unit, message=t.message, status=t.status,
        assignee_id=t.assignee_id, assignee_name=t.assignee.full_name if t.assignee else None,
        due_at=_aware(t.due_at), started_at=_aware(t.started_at), closed_at=_aware(t.closed_at),
        result_note=t.result_note, occurrences=t.occurrences,
        last_seen_at=_aware(t.last_seen_at), created_at=_aware(t.created_at),
    )


async def _reload(db: AsyncSession, task_id: int) -> FarmTask:
    return await db.scalar(
        select(FarmTask).where(FarmTask.id == task_id).execution_options(populate_existing=True)
    )


# ---------- Ai đang trực ----------
def _still_employed(at: datetime):
    day = at.astimezone(VN).date()
    return or_(Employee.end_date.is_(None), Employee.end_date >= day)


async def _scheduled_now(db: AsyncSession, at: datetime) -> set[int]:
    return set(await db.scalars(select(ShiftAssignment.employee_id).where(
        ShiftAssignment.start_at <= at, ShiftAssignment.end_at > at,
    )))


async def _present_now(db: AsyncSession, at: datetime) -> set[int]:
    return set(await db.scalars(select(AttendanceRecord.employee_id).where(
        AttendanceRecord.check_out_at.is_(None),
        AttendanceRecord.missing_checkout.is_(False),
        AttendanceRecord.check_in_at > at - PRESENT_WITHIN,
    )))


async def pick_on_duty(db: AsyncSession, at: datetime) -> Employee | None:
    """KTV trong ca và đã chấm vào -> KTV đang có mặt -> KTV có lịch ca này. Cùng nhóm thì ai ít việc hơn."""
    scheduled, present = await _scheduled_now(db, at), await _present_now(db, at)
    if not scheduled | present:
        return None
    people = list(await db.scalars(select(Employee).where(
        Employee.id.in_(scheduled | present),
        Employee.position == ON_DUTY_POSITION,
        _still_employed(at),
    )))
    if not people:
        return None
    load = dict((await db.execute(
        select(FarmTask.assignee_id, func.count())
        .where(FarmTask.status.in_(ACTIVE), FarmTask.assignee_id.in_([p.id for p in people]))
        .group_by(FarmTask.assignee_id)
    )).all())

    def rank(e: Employee) -> tuple:
        group = 0 if e.id in scheduled and e.id in present else 1 if e.id in present else 2
        # Cùng điều kiện thì ưu tiên người có tài khoản: họ thấy được phiếu trên máy
        return group, load.get(e.id, 0), e.user_id is None, e.id

    return min(people, key=rank)


# ---------- Nhận cảnh báo ----------
async def _next_code(db: AsyncSession, at: datetime) -> str:
    prefix = f"PV-{at.astimezone(VN):%Y%m%d}-"
    used = await db.scalar(select(func.count()).select_from(FarmTask).where(FarmTask.code.like(f"{prefix}%")))
    return f"{prefix}{used + 1:03d}"


def _result(task: FarmTask, created: bool) -> AlertResult:
    return AlertResult(code=task.code, created=created,
                       assignee_name=task.assignee.full_name if task.assignee else None,
                       due_at=_aware(task.due_at))


async def ingest(db: AsyncSession, alert: AlertIn, source: str, ip: str | None,
                 actor_id: int | None = None) -> AlertResult:
    """Một cảnh báo vào -> một phiếu mới, hoặc cộng vào phiếu cùng loại cùng vị trí đang mở."""
    # Xếp hàng để hai cảnh báo tới cùng lúc không tạo hai phiếu, không trùng mã
    await xact_lock(db, FARM_TASK)
    now = now_utc()
    severity = alert.severity or ("urgent" if alert.alert_type in URGENT_BY_DEFAULT else "normal")
    key = f"{alert.alert_type}|{alert.location.casefold()}"

    task = await db.scalar(
        select(FarmTask).where(FarmTask.dedupe_key == key, FarmTask.status.in_(ACTIVE))
        .with_for_update(of=FarmTask)
    )
    if task:
        task.occurrences += 1
        task.last_seen_at = now
        if alert.value is not None:
            task.value, task.unit = alert.value, alert.unit
        if severity == "urgent" and task.severity == "normal":   # nặng lên thì siết hạn
            before = {"severity": task.severity, "due_at": _aware(task.due_at).isoformat()}
            task.severity = severity
            task.due_at = min(_aware(task.due_at), now + SLA[severity])
            await write_audit(db, user_id=actor_id, action="escalate_farm_task", entity="farm_task",
                              entity_id=str(task.id), before=before,
                              after={"severity": severity, "due_at": task.due_at.isoformat()}, ip=ip)
        await db.commit()
        return _result(await _reload(db, task.id), created=False)

    assignee = await pick_on_duty(db, now)
    task = FarmTask(
        code=await _next_code(db, now), source=source, alert_type=alert.alert_type, severity=severity,
        location=alert.location, value=alert.value, unit=alert.unit, message=alert.message,
        iot_alert_ref=alert.alarm_id, dedupe_key=key, assignee_id=assignee.id if assignee else None,
        due_at=now + SLA[severity], last_seen_at=now, created_at=now,
    )
    db.add(task)
    await db.flush()
    await write_audit(db, user_id=actor_id, action="create_farm_task", entity="farm_task",
                      entity_id=str(task.id), ip=ip,
                      after={"code": task.code, "source": source, "alert_type": task.alert_type,
                             "location": task.location, "severity": severity,
                             "assignee_id": task.assignee_id})
    await db.commit()
    return _result(await _reload(db, task.id), created=True)


async def simulate(db: AsyncSession, actor: User, alert: AlertIn, ip: str | None) -> AlertResult:
    # SEED_DEV_USERS chỉ bật ở máy phát triển: chạy thật thì không cho tạo cảnh báo giả
    if not settings.seed_dev_users:
        raise ForbiddenError("Giả lập cảnh báo chỉ dùng khi chạy thử")
    return await ingest(db, alert, "simulated", ip, actor_id=actor.id)


# ---------- Xem và xử lý phiếu ----------
async def _my_employee_id(db: AsyncSession, user: User) -> int | None:
    return await db.scalar(select(Employee.id).where(Employee.user_id == user.id))


async def _can_claim(db: AsyncSession, actor: User) -> bool:
    """Ai được tự nhận phiếu chưa có người: KTV nhà nấm và quản lý trại (quyền xem nhân sự là chưa đủ)."""
    position = await db.scalar(select(Employee.position).where(Employee.user_id == actor.id))
    return position is not None and (position == ON_DUTY_POSITION or await can_manage(db, actor))


async def list_tasks(db: AsyncSession, actor: User, state: str) -> TaskListOut:
    me = await _my_employee_id(db, actor)
    query = select(FarmTask)
    if state == "active":
        # Khẩn lên trước ("urgent" > "normal"), trong cùng mức thì hạn gần trước
        query = query.where(FarmTask.status.in_(ACTIVE)).order_by(
            FarmTask.severity.desc(), FarmTask.due_at, FarmTask.id)
    else:
        query = query.where(
            FarmTask.status.not_in(ACTIVE), FarmTask.closed_at >= now_utc() - timedelta(days=HISTORY_DAYS)
        ).order_by(FarmTask.closed_at.desc()).limit(HISTORY_LIMIT)
    if actor.role.code in OWN_PROFILE_ONLY_ROLES:
        # KTV thấy việc của mình và việc chưa có ai (để nhận)
        query = query.where(or_(FarmTask.assignee_id == me, FarmTask.assignee_id.is_(None)))
    return TaskListOut(
        can_manage=await can_manage(db, actor),
        can_simulate=settings.seed_dev_users,
        can_claim=await _can_claim(db, actor),
        my_employee_id=me,
        items=[_task_out(t) for t in await db.scalars(query)],
    )


async def list_assignees(db: AsyncSession) -> list[AssigneeOut]:
    now = now_utc()
    on_duty = await _scheduled_now(db, now) | await _present_now(db, now)
    rows = list(await db.scalars(select(Employee).where(_still_employed(now))))
    rows.sort(key=lambda e: (e.id not in on_duty, e.position != ON_DUTY_POSITION, e.full_name))
    return [AssigneeOut(id=e.id, name=e.full_name, position=e.position, on_duty=e.id in on_duty)
            for e in rows]


async def _active_task(db: AsyncSession, task_id: int) -> FarmTask:
    await xact_lock(db, FARM_TASK)
    # of=FarmTask: PostgreSQL không cho khóa phía LEFT JOIN (quan hệ assignee nạp kèm)
    task = await db.scalar(
        select(FarmTask).where(FarmTask.id == task_id)
        .with_for_update(of=FarmTask).execution_options(populate_existing=True)
    )
    if not task:
        raise NotFoundError("Không tìm thấy phiếu việc")
    if task.status not in ACTIVE:
        raise ConflictError("Phiếu này đã đóng")
    return task


async def _save(db: AsyncSession, actor: User, task: FarmTask, action: str, before: dict,
                ip: str | None) -> TaskOut:
    await db.flush()
    await write_audit(db, user_id=actor.id, action=action, entity="farm_task", entity_id=str(task.id),
                      before=before, ip=ip,
                      after={"status": task.status, "assignee_id": task.assignee_id,
                             "result_note": task.result_note})
    await db.commit()
    return _task_out(await _reload(db, task.id))


def _snapshot(task: FarmTask) -> dict:
    return {"status": task.status, "assignee_id": task.assignee_id}


async def start(db: AsyncSession, actor: User, task_id: int, ip: str | None) -> TaskOut:
    me = await _my_employee_id(db, actor)
    if me is None:
        raise UnprocessableError("Tài khoản của bạn chưa gắn với hồ sơ nhân viên. Hãy báo quản lý.")
    task = await _active_task(db, task_id)
    if task.assignee_id not in (None, me):
        raise ForbiddenError("Phiếu này đã giao cho người khác")
    if task.status == "in_progress":
        raise ConflictError("Phiếu này đang được làm rồi")
    if task.assignee_id is None and not await _can_claim(db, actor):
        raise ForbiddenError("Chỉ KTV nhà nấm hoặc quản lý trại được tự nhận phiếu")
    before = _snapshot(task)
    task.assignee_id, task.status, task.started_at = me, "in_progress", now_utc()
    return await _save(db, actor, task, "start_farm_task", before, ip)


async def complete(db: AsyncSession, actor: User, task_id: int, note: str, ip: str | None) -> TaskOut:
    me = await _my_employee_id(db, actor)
    manager = await can_manage(db, actor)
    task = await _active_task(db, task_id)
    if not manager and (me is None or task.assignee_id != me):
        raise ForbiddenError("Chỉ người được giao hoặc quản lý trại được đóng phiếu")
    before = _snapshot(task)
    task.status, task.result_note = "done", note
    task.closed_at, task.closed_by = now_utc(), actor.id
    return await _save(db, actor, task, "complete_farm_task", before, ip)


async def assign(db: AsyncSession, actor: User, task_id: int, employee_id: int, ip: str | None) -> TaskOut:
    task = await _active_task(db, task_id)
    employee = await db.scalar(
        select(Employee).where(Employee.id == employee_id, _still_employed(now_utc())))
    if not employee:
        raise NotFoundError("Không tìm thấy nhân viên đang làm việc")
    before = _snapshot(task)
    if task.assignee_id != employee.id:   # đổi người thì người mới phải tự nhận lại
        task.assignee_id, task.status, task.started_at = employee.id, "open", None
    return await _save(db, actor, task, "assign_farm_task", before, ip)


async def cancel(db: AsyncSession, actor: User, task_id: int, note: str, ip: str | None) -> TaskOut:
    task = await _active_task(db, task_id)
    before = _snapshot(task)
    task.status, task.result_note = "cancelled", note
    task.closed_at, task.closed_by = now_utc(), actor.id
    return await _save(db, actor, task, "cancel_farm_task", before, ip)
