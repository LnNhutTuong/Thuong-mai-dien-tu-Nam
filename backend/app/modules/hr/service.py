"""Hồ sơ nhân sự và chứng chỉ tập huấn (FR-ERP-15)."""
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import today_vn
from app.core.errors import ConflictError, ForbiddenError, NotFoundError, UnprocessableError
from app.modules.attendance.models import AttendanceRecord
from app.modules.audit.service import write_audit
from app.modules.hr.models import Employee, EmployeeCertificate
from app.modules.hr.schemas import (
    AccountOptionOut,
    CertificateIn,
    CertificateOut,
    EmployeeIn,
    EmployeeOut,
)
from app.modules.users.models import User

EXPIRING_WITHIN_DAYS = 60
# KTV chỉ cần hồ sơ của mình (ma trận đặc tả ghi "Chấm công"), không xem thông tin người khác
OWN_PROFILE_ONLY_ROLES = {"farm_technician"}


def certificate_status(expiry: date | None, today: date) -> str:
    if expiry is None:
        return "valid"
    if expiry < today:
        return "expired"
    return "expiring" if expiry <= today + timedelta(days=EXPIRING_WITHIN_DAYS) else "valid"


def _certificate_out(c: EmployeeCertificate, today: date) -> CertificateOut:
    return CertificateOut(
        id=c.id, cert_type=c.cert_type, name=c.name, certificate_no=c.certificate_no, issuer=c.issuer,
        issued_date=c.issued_date, expiry_date=c.expiry_date, note=c.note,
        status=certificate_status(c.expiry_date, today),
    )


def _to_out(e: Employee) -> EmployeeOut:
    today = date.today()
    return EmployeeOut(
        id=e.id, code=employee_code(e.id), full_name=e.full_name, phone=e.phone, email=e.email,
        position=e.position, specialty=e.specialty, start_date=e.start_date, end_date=e.end_date,
        note=e.note, is_active=e.end_date is None or e.end_date >= today, user_id=e.user_id,
        user_email=e.user.email if e.user else None,
        user_role_name=e.user.role.name if e.user else None,
        user_active=e.user.is_active if e.user else None,
        certificates=[_certificate_out(c, today) for c in e.certificates],
    )


def _snapshot(e: Employee) -> dict:
    return {
        "full_name": e.full_name, "phone": e.phone, "email": e.email, "position": e.position,
        "specialty": e.specialty, "start_date": e.start_date.isoformat() if e.start_date else None,
        "end_date": e.end_date.isoformat() if e.end_date else None, "note": e.note, "user_id": e.user_id,
    }


def _certificate_snapshot(c: EmployeeCertificate) -> dict:
    return {
        "employee_id": c.employee_id, "cert_type": c.cert_type, "name": c.name,
        "certificate_no": c.certificate_no, "issuer": c.issuer, "issued_date": c.issued_date.isoformat(),
        "expiry_date": c.expiry_date.isoformat() if c.expiry_date else None, "note": c.note,
    }


async def _get(db: AsyncSession, employee_id: int, *, lock: bool = False) -> Employee:
    query = select(Employee).where(Employee.id == employee_id).execution_options(populate_existing=True)
    if lock:
        # of=Employee: bảng users được join ngoài nên không khóa được
        query = query.with_for_update(of=Employee)
    employee = await db.scalar(query)
    if not employee:
        raise NotFoundError("Không tìm thấy hồ sơ nhân viên")
    return employee


def _visible_to(actor: User):
    query = select(Employee).order_by(Employee.id)
    if actor.role.code in OWN_PROFILE_ONLY_ROLES:
        query = query.where(Employee.user_id == actor.id)
    return query


async def list_employees(db: AsyncSession, actor: User) -> list[EmployeeOut]:
    return [_to_out(e) for e in await db.scalars(_visible_to(actor))]


async def get_employee(db: AsyncSession, actor: User, employee_id: int) -> EmployeeOut:
    employee = await _get(db, employee_id)
    if actor.role.code in OWN_PROFILE_ONLY_ROLES and employee.user_id != actor.id:
        raise NotFoundError("Không tìm thấy hồ sơ nhân viên")
    return _to_out(employee)


async def list_account_options(db: AsyncSession) -> list[AccountOptionOut]:
    linked = dict((await db.execute(
        select(Employee.user_id, Employee.id).where(Employee.user_id.is_not(None))
    )).all())
    users = await db.scalars(select(User).where(User.is_active.is_(True)).order_by(User.full_name))
    return [
        AccountOptionOut(id=u.id, email=u.email, full_name=u.full_name, role_name=u.role.name,
                         employee_id=linked.get(u.id))
        for u in users
    ]


async def _check_account(db: AsyncSession, user_id: int | None, employee_id: int | None) -> None:
    if user_id is None:
        return
    if not await db.get(User, user_id):
        raise UnprocessableError("Tài khoản đăng nhập không tồn tại")
    other = await db.scalar(select(Employee.id).where(Employee.user_id == user_id))
    if other is not None and other != employee_id:
        raise ConflictError("Tài khoản này đã gắn với nhân viên khác")


async def _flush_employee(db: AsyncSession) -> None:
    try:
        await db.flush()
    except IntegrityError:   # hai người cùng gắn một tài khoản cùng lúc
        await db.rollback()
        raise ConflictError("Tài khoản này đã gắn với nhân viên khác")


def employee_code(employee_id: int) -> str:
    return f"NV-{employee_id:03d}"


def _check_link_permission(actor: User) -> None:
    # gắn tài khoản quyết định ai đăng nhập thay mặt người này, nên thuộc quyền quản trị tài khoản
    if actor.role.code != "super_admin":
        raise ForbiddenError("Chỉ Super Admin được gắn hoặc gỡ tài khoản đăng nhập")


async def _keep_name(db: AsyncSession, user_id: int | None, full_name: str) -> None:
    """Gỡ liên kết thì tài khoản giữ lại tên đang hiển thị."""
    if user_id is not None and (user := await db.get(User, user_id)):
        user.account_name = full_name


async def account_links(db: AsyncSession) -> dict[int, int]:
    """{user_id: employee_id} của các hồ sơ đã gắn tài khoản."""
    rows = await db.execute(select(Employee.user_id, Employee.id).where(Employee.user_id.is_not(None)))
    return dict(rows.all())


async def employee_rows(db: AsyncSession) -> list[Employee]:
    """Hồ sơ đang làm việc, để màn tài khoản chọn chủ tài khoản."""
    query = select(Employee).where((Employee.end_date.is_(None)) | (Employee.end_date >= today_vn()))
    return list(await db.scalars(query.order_by(Employee.full_name)))


async def set_account_link(db: AsyncSession, user: User, employee_id: int | None) -> None:
    """Đổi hồ sơ gắn với tài khoản. Người gọi (module tài khoản) tự ghi audit và commit."""
    current = await db.scalar(select(Employee).where(Employee.user_id == user.id).with_for_update(of=Employee))
    if (current.id if current else None) == employee_id:
        return
    target = None
    if employee_id is not None:
        target = await _get(db, employee_id, lock=True)
        if target.user_id is not None and target.user_id != user.id:
            raise ConflictError("Nhân viên này đã có tài khoản")
        if target.end_date and target.end_date < today_vn():
            raise UnprocessableError("Nhân viên đã nghỉ việc, không gắn tài khoản")
    if current:
        user.account_name = current.full_name
        current.user_id = None
        await _flush_employee(db)   # nhả liên kết cũ trước vì user_id là duy nhất
    if target:
        target.user_id = user.id
        await _flush_employee(db)


async def create_employee(db: AsyncSession, actor: User, body: EmployeeIn, ip: str | None) -> EmployeeOut:
    if body.user_id is not None:
        _check_link_permission(actor)
    await _check_account(db, body.user_id, None)
    employee = Employee(**body.model_dump())
    db.add(employee)
    await _flush_employee(db)
    await write_audit(db, user_id=actor.id, action="create_employee", entity="employee",
                      entity_id=str(employee.id), after=_snapshot(employee), ip=ip)
    await db.commit()
    return _to_out(await _get(db, employee.id))


async def update_employee(
    db: AsyncSession, actor: User, employee_id: int, body: EmployeeIn, ip: str | None
) -> EmployeeOut:
    employee = await _get(db, employee_id, lock=True)
    data = body.model_dump()
    if "user_id" not in body.model_fields_set:
        data["user_id"] = employee.user_id   # form nhân sự không đụng tới liên kết tài khoản
    if data["user_id"] != employee.user_id:
        _check_link_permission(actor)
        await _check_account(db, data["user_id"], employee.id)
        await _keep_name(db, employee.user_id, data["full_name"])
    before = _snapshot(employee)
    for field, value in data.items():
        setattr(employee, field, value)
    await _flush_employee(db)
    await write_audit(db, user_id=actor.id, action="update_employee", entity="employee",
                      entity_id=str(employee.id), before=before, after=_snapshot(employee), ip=ip)
    await db.commit()
    return _to_out(await _get(db, employee.id))


async def delete_employee(db: AsyncSession, actor: User, employee_id: int, ip: str | None) -> None:
    """Chỉ để xóa hồ sơ nhập nhầm; người nghỉ việc thì ghi ngày nghỉ."""
    employee = await _get(db, employee_id, lock=True)
    if await db.scalar(select(AttendanceRecord.id).where(AttendanceRecord.employee_id == employee.id).limit(1)):
        raise ConflictError("Nhân viên đã có dữ liệu chấm công, không xóa được. Hãy ghi ngày nghỉ.")
    before = _snapshot(employee) | {"certificates": [_certificate_snapshot(c) for c in employee.certificates]}
    await _keep_name(db, employee.user_id, employee.full_name)
    await db.delete(employee)
    await db.flush()
    await write_audit(db, user_id=actor.id, action="delete_employee", entity="employee",
                      entity_id=str(employee_id), before=before, ip=ip)
    await db.commit()


def _check_issued(body: CertificateIn) -> None:
    if body.issued_date > date.today():
        raise UnprocessableError("Ngày cấp không được lớn hơn hôm nay")


async def add_certificate(
    db: AsyncSession, actor: User, employee_id: int, body: CertificateIn, ip: str | None
) -> EmployeeOut:
    employee = await _get(db, employee_id, lock=True)
    _check_issued(body)
    certificate = EmployeeCertificate(employee_id=employee.id, **body.model_dump())
    db.add(certificate)
    await db.flush()
    await write_audit(db, user_id=actor.id, action="create_certificate", entity="employee_certificate",
                      entity_id=str(certificate.id), after=_certificate_snapshot(certificate), ip=ip)
    await db.commit()
    return _to_out(await _get(db, employee_id))


async def _get_certificate(db: AsyncSession, certificate_id: int) -> EmployeeCertificate:
    certificate = await db.get(EmployeeCertificate, certificate_id, with_for_update=True)
    if not certificate:
        raise NotFoundError("Không tìm thấy chứng chỉ")
    return certificate


async def update_certificate(
    db: AsyncSession, actor: User, certificate_id: int, body: CertificateIn, ip: str | None
) -> EmployeeOut:
    certificate = await _get_certificate(db, certificate_id)
    _check_issued(body)
    before = _certificate_snapshot(certificate)
    for field, value in body.model_dump().items():
        setattr(certificate, field, value)
    await db.flush()
    await write_audit(db, user_id=actor.id, action="update_certificate", entity="employee_certificate",
                      entity_id=str(certificate.id), before=before,
                      after=_certificate_snapshot(certificate), ip=ip)
    await db.commit()
    return _to_out(await _get(db, certificate.employee_id))


async def delete_certificate(
    db: AsyncSession, actor: User, certificate_id: int, ip: str | None
) -> EmployeeOut:
    certificate = await _get_certificate(db, certificate_id)
    employee_id = certificate.employee_id
    before = _certificate_snapshot(certificate)
    await db.delete(certificate)
    await db.flush()
    await write_audit(db, user_id=actor.id, action="delete_certificate", entity="employee_certificate",
                      entity_id=str(certificate_id), before=before, ip=ip)
    await db.commit()
    return _to_out(await _get(db, employee_id))
