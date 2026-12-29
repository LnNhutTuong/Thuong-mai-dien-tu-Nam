"""Ca trực và chấm công bằng QR tại cửa, xác thực bằng Wi-Fi trại hoặc GPS (FR-ERP-16)."""
import ipaddress
import secrets
from datetime import date, datetime, time, timedelta, timezone
from math import asin, cos, radians, sin, sqrt

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError, ForbiddenError, NotFoundError, UnprocessableError
from app.modules.attendance.models import AttendanceRecord, AttendanceSetting, ShiftAssignment
from app.modules.attendance.schemas import (
    AssignmentIn,
    AssignmentOut,
    AssignResult,
    EmployeeBrief,
    MeOut,
    PunchIn,
    RecordIn,
    RecordOut,
    RecordUpdate,
    SettingsIn,
    SettingsOut,
    ShiftTimeOut,
    parse_networks,
)
from app.modules.audit.service import write_audit
from app.modules.auth.deps import has_permission
from app.modules.hr.models import Employee
from app.modules.hr.service import OWN_PROFILE_ONLY_ROLES
from app.modules.users.models import User

VN = timezone(timedelta(hours=7))   # Việt Nam không đổi giờ theo mùa
DEFAULT_SHIFT_TIMES = {"morning": ["06:00", "14:00"], "afternoon": ["14:00", "22:00"], "night": ["22:00", "06:00"]}
DEFAULT_RADIUS_M = 100
EARLY_CHECK_IN = timedelta(hours=2)   # được chấm vào sớm tối đa chừng này để tính cho ca
STALE_AFTER = timedelta(hours=16)   # chấm vào quá lâu mà không chấm ra = quên
MAX_ACCURACY_M = 100
MAX_ASSIGN_DAYS = 31
MAX_QUERY_DAYS = 62
# Ma trận đặc tả ghi Quản lý Trại phụ trách "Ca/KPI"
SHIFT_MANAGER_ROLES = {"farm_manager"}


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def today_vn() -> date:
    return now_utc().astimezone(VN).date()


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)   # SQLite trả giờ không kèm múi


def _clock(value: datetime) -> str:
    return _aware(value).astimezone(VN).strftime("%H:%M %d/%m")


async def can_manage(db: AsyncSession, user: User) -> bool:
    return user.role.code in SHIFT_MANAGER_ROLES or await has_permission(db, user, "hr", "update")


def _brief(e: Employee) -> EmployeeBrief:
    return EmployeeBrief(id=e.id, code=f"NV-{e.id:03d}", full_name=e.full_name)


def _assignment_out(a: ShiftAssignment, attended: set[int]) -> AssignmentOut:
    return AssignmentOut(
        id=a.id, employee_id=a.employee_id, employee_code=f"NV-{a.employee_id:03d}",
        employee_name=a.employee.full_name, work_date=a.work_date, shift_code=a.shift_code,
        start_at=_aware(a.start_at), end_at=_aware(a.end_at), note=a.note, attended=a.id in attended,
    )


def _record_out(r: AttendanceRecord) -> RecordOut:
    # Lần chấm còn mở nhưng đã quá lâu cũng báo thiếu giờ ra
    stale = r.check_out_at is None and now_utc() - _aware(r.check_in_at) >= STALE_AFTER
    return RecordOut(
        id=r.id, employee_id=r.employee_id, employee_code=f"NV-{r.employee_id:03d}",
        employee_name=r.employee.full_name, work_date=r.work_date,
        shift_code=r.assignment.shift_code if r.assignment else None,
        check_in_at=_aware(r.check_in_at),
        check_out_at=_aware(r.check_out_at) if r.check_out_at else None,
        check_in_method=r.check_in_method, check_in_distance_m=r.check_in_distance_m,
        check_out_method=r.check_out_method, check_out_distance_m=r.check_out_distance_m,
        late_minutes=r.late_minutes, early_minutes=r.early_minutes,
        missing_checkout=r.missing_checkout or stale, note=r.note, adjusted=r.adjusted_at is not None,
    )


async def _record(db: AsyncSession, record_id: int) -> RecordOut:
    record = await db.scalar(
        select(AttendanceRecord).where(AttendanceRecord.id == record_id)
        .execution_options(populate_existing=True)
    )
    return _record_out(record)


# ---------- Cấu hình điểm chấm công ----------
async def _settings_for_update(db: AsyncSession) -> AttendanceSetting:
    row = await db.get(AttendanceSetting, 1, with_for_update=True)
    if row:
        return row
    row = AttendanceSetting(id=1, qr_token=secrets.token_urlsafe(24), radius_m=DEFAULT_RADIUS_M,
                            wifi_networks="", shift_times=DEFAULT_SHIFT_TIMES)
    db.add(row)
    try:
        await db.flush()
    except IntegrityError:   # hai người cùng mở trang cấu hình lần đầu
        await db.rollback()
        row = await db.get(AttendanceSetting, 1, with_for_update=True)
    return row


def _settings_out(row: AttendanceSetting, ip: str | None) -> SettingsOut:
    return SettingsOut(
        qr_token=row.qr_token, public_url=row.public_url, latitude=row.latitude, longitude=row.longitude,
        radius_m=row.radius_m, wifi_networks=row.wifi_networks, your_ip=ip,
        shift_times={code: ShiftTimeOut(start=t[0], end=t[1]) for code, t in row.shift_times.items()},
    )


def _settings_snapshot(row: AttendanceSetting) -> dict:
    # Không ghi mã QR vào nhật ký
    return {"public_url": row.public_url, "latitude": row.latitude, "longitude": row.longitude,
            "radius_m": row.radius_m, "wifi_networks": row.wifi_networks, "shift_times": row.shift_times}


async def get_settings(db: AsyncSession, ip: str | None) -> SettingsOut:
    row = await _settings_for_update(db)
    out = _settings_out(row, ip)
    await db.commit()
    return out


async def update_settings(db: AsyncSession, actor: User, body: SettingsIn, ip: str | None) -> SettingsOut:
    row = await _settings_for_update(db)
    before = _settings_snapshot(row)
    for field in ("public_url", "latitude", "longitude", "radius_m", "wifi_networks"):
        setattr(row, field, getattr(body, field))
    row.shift_times = {
        code: [t.start.strftime("%H:%M"), t.end.strftime("%H:%M")] for code, t in body.shift_times.items()
    }
    await db.flush()
    await write_audit(db, user_id=actor.id, action="update_attendance_settings", entity="attendance_settings",
                      entity_id="1", before=before, after=_settings_snapshot(row), ip=ip)
    out = _settings_out(row, ip)
    await db.commit()
    return out


async def rotate_qr(db: AsyncSession, actor: User, ip: str | None) -> SettingsOut:
    row = await _settings_for_update(db)
    row.qr_token = secrets.token_urlsafe(24)
    await db.flush()
    await write_audit(db, user_id=actor.id, action="rotate_checkin_qr", entity="attendance_settings",
                      entity_id="1", ip=ip)
    out = _settings_out(row, ip)
    await db.commit()
    return out


# ---------- Phân ca ----------
def _shift_window(day: date, times: list[str]) -> tuple[datetime, datetime]:
    start = datetime.combine(day, time.fromisoformat(times[0]), VN)
    end = datetime.combine(day, time.fromisoformat(times[1]), VN)
    if end <= start:   # ca đêm vắt qua ngày hôm sau
        end += timedelta(days=1)
    return start.astimezone(timezone.utc), end.astimezone(timezone.utc)


async def list_employees(db: AsyncSession) -> list[EmployeeBrief]:
    rows = await db.scalars(
        select(Employee)
        .where((Employee.end_date.is_(None)) | (Employee.end_date >= today_vn()))
        .order_by(Employee.id)
    )
    return [_brief(e) for e in rows]


async def _lock_employee(db: AsyncSession, employee_id: int) -> Employee:
    employee = await db.scalar(
        select(Employee).where(Employee.id == employee_id).with_for_update(of=Employee)
    )
    if not employee:
        raise NotFoundError("Không tìm thấy hồ sơ nhân viên")
    return employee


async def assign(db: AsyncSession, actor: User, body: AssignmentIn, ip: str | None) -> AssignResult:
    last = body.date_to or body.date_from
    days = (last - body.date_from).days + 1
    if not 1 <= days <= MAX_ASSIGN_DAYS:
        raise UnprocessableError(f"Khoảng ngày phải từ 1 đến {MAX_ASSIGN_DAYS} ngày")
    employee = await _lock_employee(db, body.employee_id)
    if employee.end_date and last > employee.end_date:
        raise UnprocessableError(f"Nhân viên nghỉ việc từ ngày {employee.end_date:%d/%m/%Y}")

    config = await db.get(AttendanceSetting, 1)
    times = (config.shift_times if config else DEFAULT_SHIFT_TIMES)[body.shift_code]
    taken = set(await db.scalars(select(ShiftAssignment.work_date).where(
        ShiftAssignment.employee_id == employee.id, ShiftAssignment.shift_code == body.shift_code,
        ShiftAssignment.work_date.between(body.date_from, last),
    )))
    created = []
    for offset in range(days):
        day = body.date_from + timedelta(days=offset)
        if day in taken:
            continue
        start, end = _shift_window(day, times)
        db.add(ShiftAssignment(employee_id=employee.id, work_date=day, shift_code=body.shift_code,
                               start_at=start, end_at=end, note=body.note, created_by=actor.id))
        created.append(day.isoformat())
    if created:
        await db.flush()
        await write_audit(db, user_id=actor.id, action="assign_shift", entity="shift_assignment",
                          entity_id=str(employee.id),
                          after={"employee_id": employee.id, "shift_code": body.shift_code, "dates": created},
                          ip=ip)
    await db.commit()
    return AssignResult(created=len(created), skipped=days - len(created))


async def unassign(db: AsyncSession, actor: User, assignment_id: int, ip: str | None) -> None:
    assignment = await db.scalar(
        select(ShiftAssignment).where(ShiftAssignment.id == assignment_id)
        .with_for_update(of=ShiftAssignment)
    )
    if not assignment:
        raise NotFoundError("Không tìm thấy ca đã xếp")
    # Chờ lần chấm công đang dở của người này xong rồi mới kiểm tra
    await _lock_employee(db, assignment.employee_id)
    if await db.scalar(select(AttendanceRecord.id)
                       .where(AttendanceRecord.assignment_id == assignment.id).limit(1)):
        raise ConflictError("Ca này đã có chấm công, không bỏ được")
    before = {"employee_id": assignment.employee_id, "shift_code": assignment.shift_code,
              "work_date": assignment.work_date.isoformat()}
    await db.delete(assignment)
    await db.flush()
    await write_audit(db, user_id=actor.id, action="unassign_shift", entity="shift_assignment",
                      entity_id=str(assignment_id), before=before, ip=ip)
    await db.commit()


def _check_range(date_from: date, date_to: date) -> None:
    if not 0 <= (date_to - date_from).days < MAX_QUERY_DAYS:
        raise UnprocessableError(f"Chỉ xem được tối đa {MAX_QUERY_DAYS} ngày mỗi lần")


async def _attended(db: AsyncSession, assignments: list[ShiftAssignment]) -> set[int]:
    ids = [a.id for a in assignments]
    if not ids:
        return set()
    return set(await db.scalars(
        select(AttendanceRecord.assignment_id).where(AttendanceRecord.assignment_id.in_(ids))
    ))


async def list_schedule(db: AsyncSession, actor: User, date_from: date, date_to: date) -> list[AssignmentOut]:
    _check_range(date_from, date_to)
    query = (
        select(ShiftAssignment)
        .where(ShiftAssignment.work_date.between(date_from, date_to))
        .order_by(ShiftAssignment.work_date, ShiftAssignment.start_at, ShiftAssignment.employee_id)
    )
    if actor.role.code in OWN_PROFILE_ONLY_ROLES:
        query = query.where(ShiftAssignment.employee_id.in_(
            select(Employee.id).where(Employee.user_id == actor.id)
        ))
    rows = list(await db.scalars(query))
    attended = await _attended(db, rows)
    return [_assignment_out(a, attended) for a in rows]


async def list_records(db: AsyncSession, actor: User, date_from: date, date_to: date) -> list[RecordOut]:
    _check_range(date_from, date_to)
    query = (
        select(AttendanceRecord)
        .where(AttendanceRecord.work_date.between(date_from, date_to))
        .order_by(AttendanceRecord.work_date.desc(), AttendanceRecord.check_in_at.desc())
    )
    if actor.role.code in OWN_PROFILE_ONLY_ROLES:
        query = query.where(AttendanceRecord.employee_id.in_(
            select(Employee.id).where(Employee.user_id == actor.id)
        ))
    return [_record_out(r) for r in await db.scalars(query)]


# ---------- Chấm công ----------
def distance_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = radians(lat1), radians(lat2)
    a = sin((p2 - p1) / 2) ** 2 + cos(p1) * cos(p2) * sin(radians(lon2 - lon1) / 2) ** 2
    return 2 * 6_371_000 * asin(sqrt(a))


def _in_farm_wifi(ip: str | None, networks: str) -> bool:
    try:
        address = ipaddress.ip_address(ip or "")
    except ValueError:
        return False
    address = getattr(address, "ipv4_mapped", None) or address
    return any(address in network for network in parse_networks(networks))


def _verify_place(config: AttendanceSetting, body: PunchIn, ip: str | None) -> tuple[str, int | None]:
    """Đạt một trong hai: đang dùng Wi-Fi của trại, hoặc GPS nằm trong bán kính."""
    if _in_farm_wifi(ip, config.wifi_networks):
        return "wifi", None
    has_point = config.latitude is not None and config.longitude is not None
    has_wifi = bool(config.wifi_networks)
    if not has_point:
        if not has_wifi:
            raise UnprocessableError("Điểm chấm công chưa khai vị trí hoặc Wi-Fi của trại. Hãy báo quản lý.")
        raise UnprocessableError("Điện thoại chưa dùng Wi-Fi của trại. Kết nối Wi-Fi của trại rồi thử lại.")
    if body.latitude is None or body.longitude is None:
        other = " hoặc kết nối Wi-Fi của trại" if has_wifi else ""
        raise UnprocessableError(f"Không lấy được vị trí. Hãy cho phép định vị{other} rồi thử lại.")
    if body.accuracy is None or body.accuracy > MAX_ACCURACY_M:
        raise UnprocessableError(
            f"Định vị chưa đủ chính xác (cần sai số dưới {MAX_ACCURACY_M} m). Ra chỗ thoáng rồi thử lại."
        )
    distance = distance_m(config.latitude, config.longitude, body.latitude, body.longitude)
    if distance > config.radius_m:
        raise UnprocessableError(
            f"Bạn đang cách điểm chấm công khoảng {round(distance)} m (cho phép {config.radius_m} m)."
        )
    return "gps", round(distance)


async def _verify_punch(db: AsyncSession, body: PunchIn, ip: str | None) -> tuple[str, int | None]:
    config = await db.get(AttendanceSetting, 1)
    if not config or not secrets.compare_digest(body.token.encode(), config.qr_token.encode()):
        raise UnprocessableError("Mã QR không đúng hoặc đã được thay mã mới. Hãy quét mã đang dán ở cửa.")
    return _verify_place(config, body, ip)


async def _my_employee(db: AsyncSession, user: User) -> Employee:
    """Khóa hồ sơ để hai lần bấm cùng lúc phải xếp hàng."""
    employee = await db.scalar(
        select(Employee).where(Employee.user_id == user.id).with_for_update(of=Employee)
    )
    if not employee:
        raise UnprocessableError("Tài khoản của bạn chưa gắn với hồ sơ nhân viên. Hãy báo quản lý.")
    if employee.end_date and employee.end_date < today_vn():
        raise ForbiddenError("Hồ sơ nhân viên đã nghỉ việc, không chấm công được.")
    return employee


async def _open_record(db: AsyncSession, employee_id: int) -> AttendanceRecord | None:
    return await db.scalar(
        select(AttendanceRecord)
        .where(AttendanceRecord.employee_id == employee_id, AttendanceRecord.check_out_at.is_(None),
               AttendanceRecord.missing_checkout.is_(False))
        .with_for_update(of=AttendanceRecord)
    )


async def _matching_assignment(db: AsyncSession, employee_id: int, at: datetime) -> ShiftAssignment | None:
    """Ca đang diễn ra hoặc sắp bắt đầu, lấy ca có giờ vào gần nhất."""
    rows = list(await db.scalars(select(ShiftAssignment).where(
        ShiftAssignment.employee_id == employee_id,
        ShiftAssignment.start_at <= at + EARLY_CHECK_IN,
        ShiftAssignment.end_at > at,
    )))
    return min(rows, key=lambda a: abs(at - _aware(a.start_at)), default=None)


async def _recount(db: AsyncSession, assignment: ShiftAssignment | None) -> None:
    """Một ca có thể vào - ra nhiều lần: đi trễ tính ở lần vào đầu, về sớm tính ở lần ra cuối."""
    if assignment is None:
        return
    rows = list(await db.scalars(
        select(AttendanceRecord).where(AttendanceRecord.assignment_id == assignment.id)
        .order_by(AttendanceRecord.check_in_at, AttendanceRecord.id)
    ))
    for index, row in enumerate(rows):
        row.late_minutes = row.early_minutes = None
        if index == 0:
            late = _aware(row.check_in_at) - _aware(assignment.start_at)
            row.late_minutes = max(0, int(late.total_seconds() // 60))
        if index == len(rows) - 1 and row.check_out_at:
            early = _aware(assignment.end_at) - _aware(row.check_out_at)
            row.early_minutes = max(0, int(early.total_seconds() // 60))
    await db.flush()


async def _flush_record(db: AsyncSession) -> None:
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Đang có một lần chấm vào chưa chấm ra")


def _punch_snapshot(r: AttendanceRecord) -> dict:
    return {
        "employee_id": r.employee_id, "assignment_id": r.assignment_id,
        "check_in_at": _aware(r.check_in_at).isoformat(),
        "check_out_at": _aware(r.check_out_at).isoformat() if r.check_out_at else None,
        "check_in_method": r.check_in_method, "check_out_method": r.check_out_method, "note": r.note,
    }


async def check_in(db: AsyncSession, user: User, body: PunchIn, ip: str | None) -> RecordOut:
    employee = await _my_employee(db, user)
    method, distance = await _verify_punch(db, body, ip)
    now = now_utc()
    current = await _open_record(db, employee.id)
    if current:
        if now - _aware(current.check_in_at) < STALE_AFTER:
            raise ConflictError(f"Bạn đã chấm vào lúc {_clock(current.check_in_at)} rồi")
        current.missing_checkout = True
        await db.flush()
    assignment = await _matching_assignment(db, employee.id, now)
    record = AttendanceRecord(
        employee_id=employee.id, assignment_id=assignment.id if assignment else None,
        work_date=assignment.work_date if assignment else today_vn(),
        check_in_at=now, check_in_method=method, check_in_distance_m=distance,
    )
    db.add(record)
    await _flush_record(db)
    await _recount(db, assignment)
    await write_audit(db, user_id=user.id, action="check_in", entity="attendance",
                      entity_id=str(record.id), after=_punch_snapshot(record), ip=ip)
    await db.commit()
    return await _record(db, record.id)


async def check_out(db: AsyncSession, user: User, body: PunchIn, ip: str | None) -> RecordOut:
    employee = await _my_employee(db, user)
    method, distance = await _verify_punch(db, body, ip)
    now = now_utc()
    record = await _open_record(db, employee.id)
    if not record:
        raise ConflictError("Bạn chưa chấm vào")
    if now - _aware(record.check_in_at) >= STALE_AFTER:
        raise ConflictError(
            f"Lần chấm vào lúc {_clock(record.check_in_at)} đã quá 16 giờ. Hãy báo quản lý sửa công."
        )
    record.check_out_at, record.check_out_method, record.check_out_distance_m = now, method, distance
    await db.flush()
    await _recount(db, record.assignment)
    await write_audit(db, user_id=user.id, action="check_out", entity="attendance",
                      entity_id=str(record.id), after=_punch_snapshot(record), ip=ip)
    await db.commit()
    return await _record(db, record.id)


# ---------- Quản lý nhập / sửa công ----------
async def _check_manual_times(
    db: AsyncSession, employee_id: int, start: datetime, end: datetime | None, skip_id: int | None
) -> None:
    now = now_utc()
    if start > now or (end and end > now):
        raise UnprocessableError("Không nhập công cho thời gian chưa tới")
    others = await db.scalars(select(AttendanceRecord).where(
        AttendanceRecord.employee_id == employee_id,
        AttendanceRecord.check_in_at > start - timedelta(days=2),
        AttendanceRecord.check_in_at < start + timedelta(days=2),
    ))
    for other in others:
        if other.id == skip_id:
            continue
        other_start = _aware(other.check_in_at)
        other_end = _aware(other.check_out_at) if other.check_out_at else other_start
        overlap = other_start < (end or start) and start < other_end
        if overlap or other_start == start:
            raise ConflictError(f"Trùng giờ với lần chấm công lúc {_clock(other.check_in_at)}")


async def add_record(db: AsyncSession, actor: User, body: RecordIn, ip: str | None) -> RecordOut:
    employee = await _lock_employee(db, body.employee_id)
    start = body.check_in_at.astimezone(timezone.utc)
    end = body.check_out_at.astimezone(timezone.utc) if body.check_out_at else None
    await _check_manual_times(db, employee.id, start, end, None)
    assignment = await _matching_assignment(db, employee.id, start)
    record = AttendanceRecord(
        employee_id=employee.id, assignment_id=assignment.id if assignment else None,
        work_date=assignment.work_date if assignment else start.astimezone(VN).date(),
        check_in_at=start, check_out_at=end, check_in_method="manual",
        check_out_method="manual" if end else None, note=body.note,
        adjusted_by=actor.id, adjusted_at=now_utc(),
    )
    db.add(record)
    await _flush_record(db)
    await _recount(db, assignment)
    await write_audit(db, user_id=actor.id, action="create_attendance", entity="attendance",
                      entity_id=str(record.id), after=_punch_snapshot(record), ip=ip)
    await db.commit()
    return await _record(db, record.id)


async def update_record(
    db: AsyncSession, actor: User, record_id: int, body: RecordUpdate, ip: str | None
) -> RecordOut:
    employee_id = await db.scalar(
        select(AttendanceRecord.employee_id).where(AttendanceRecord.id == record_id)
    )
    if employee_id is None:
        raise NotFoundError("Không tìm thấy lần chấm công")
    await _lock_employee(db, employee_id)
    record = await db.scalar(
        select(AttendanceRecord).where(AttendanceRecord.id == record_id)
        .with_for_update(of=AttendanceRecord).execution_options(populate_existing=True)
    )
    start = body.check_in_at.astimezone(timezone.utc)
    end = body.check_out_at.astimezone(timezone.utc) if body.check_out_at else None
    await _check_manual_times(db, employee_id, start, end, record.id)
    before = _punch_snapshot(record)
    assignment = record.assignment or await _matching_assignment(db, employee_id, start)
    if assignment:
        record.assignment_id, record.work_date = assignment.id, assignment.work_date
    else:
        record.work_date = start.astimezone(VN).date()
    # Chỉ đổi cách xác thực ở mốc giờ bị sửa (so đến phút vì ô nhập không có giây)
    minute = lambda value: _aware(value).astimezone(timezone.utc).replace(second=0, microsecond=0)
    if minute(record.check_in_at) != minute(start):
        record.check_in_at, record.check_in_method, record.check_in_distance_m = start, "manual", None
    if end is None:
        record.check_out_at = record.check_out_method = record.check_out_distance_m = None
    elif record.check_out_at is None or minute(record.check_out_at) != minute(end):
        record.check_out_at, record.check_out_method, record.check_out_distance_m = end, "manual", None
    if end:
        record.missing_checkout = False
    record.note, record.adjusted_by, record.adjusted_at = body.note, actor.id, now_utc()
    await _flush_record(db)
    await _recount(db, assignment)
    await write_audit(db, user_id=actor.id, action="update_attendance", entity="attendance",
                      entity_id=str(record.id), before=before, after=_punch_snapshot(record), ip=ip)
    await db.commit()
    return await _record(db, record.id)


async def my_attendance(db: AsyncSession, user: User) -> MeOut:
    manage = await can_manage(db, user)
    employee = await db.scalar(select(Employee).where(Employee.user_id == user.id))
    if not employee:
        return MeOut(employee=None, can_manage=manage, open_record=None, upcoming=[], recent=[])
    now, today = now_utc(), today_vn()
    upcoming = list(await db.scalars(
        select(ShiftAssignment)
        .where(ShiftAssignment.employee_id == employee.id, ShiftAssignment.end_at > now,
               ShiftAssignment.work_date <= today + timedelta(days=7))
        .order_by(ShiftAssignment.start_at)
    ))
    recent = [_record_out(r) for r in await db.scalars(
        select(AttendanceRecord)
        .where(AttendanceRecord.employee_id == employee.id,
               AttendanceRecord.work_date >= today - timedelta(days=14))
        .order_by(AttendanceRecord.check_in_at.desc())
    )]
    open_record = next((r for r in recent if r.check_out_at is None and not r.missing_checkout), None)
    attended = await _attended(db, upcoming)
    return MeOut(employee=_brief(employee), can_manage=manage, open_record=open_record,
                 upcoming=[_assignment_out(a, attended) for a in upcoming], recent=recent)
