from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError, NotFoundError
from app.modules.audit.service import write_audit
from app.modules.users.models import User
from app.modules.warehouses.models import Bin, Warehouse
from app.modules.warehouses.schemas import BinIn, BinOut, WarehouseIn, WarehouseOut


def _wh_out(w: Warehouse, bin_count: int) -> WarehouseOut:
    return WarehouseOut(id=w.id, code=w.code, name=w.name, kind=w.kind, description=w.description,
                        is_active=w.is_active, bin_count=bin_count)


def _bin_out(b: Bin) -> BinOut:
    return BinOut(id=b.id, warehouse_id=b.warehouse_id, code=b.code,
                  description=b.description, is_active=b.is_active)


def _snapshot(obj) -> dict:
    return {c.name: getattr(obj, c.name) for c in obj.__table__.columns
            if c.name not in ("created_at", "updated_at")}


async def _get_warehouse(db: AsyncSession, warehouse_id: int) -> Warehouse:
    w = await db.get(Warehouse, warehouse_id)
    if not w:
        raise NotFoundError("Không tìm thấy kho")
    return w


async def _get_bin(db: AsyncSession, warehouse_id: int, bin_id: int) -> Bin:
    b = await db.get(Bin, bin_id)
    if not b or b.warehouse_id != warehouse_id:
        raise NotFoundError("Không tìm thấy vị trí kệ")
    return b


async def _count_bins(db: AsyncSession, warehouse_id: int) -> int:
    return await db.scalar(select(func.count(Bin.id)).where(Bin.warehouse_id == warehouse_id)) or 0


# ---------------- Kho ----------------
async def list_warehouses(db: AsyncSession) -> list[WarehouseOut]:
    counts = dict((await db.execute(select(Bin.warehouse_id, func.count(Bin.id)).group_by(Bin.warehouse_id))).all())
    rows = (await db.scalars(select(Warehouse).order_by(Warehouse.code))).all()
    return [_wh_out(w, counts.get(w.id, 0)) for w in rows]


async def create_warehouse(db: AsyncSession, actor: User, body: WarehouseIn, ip: str | None) -> WarehouseOut:
    w = Warehouse(code=body.code.strip(), name=body.name.strip(), kind=body.kind.value,
                  description=body.description, is_active=body.is_active)
    db.add(w)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError(f"Mã kho đã tồn tại: {body.code}")
    await write_audit(db, user_id=actor.id, action="create_warehouse", entity="warehouse",
                      entity_id=str(w.id), after=_snapshot(w), ip=ip)
    await db.commit()
    return _wh_out(w, 0)


async def update_warehouse(db: AsyncSession, actor: User, warehouse_id: int, body: WarehouseIn,
                           ip: str | None) -> WarehouseOut:
    w = await _get_warehouse(db, warehouse_id)
    before = _snapshot(w)
    w.code, w.name, w.kind = body.code.strip(), body.name.strip(), body.kind.value
    w.description, w.is_active = body.description, body.is_active
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError(f"Mã kho đã tồn tại: {body.code}")
    await write_audit(db, user_id=actor.id, action="update_warehouse", entity="warehouse",
                      entity_id=str(w.id), before=before, after=_snapshot(w), ip=ip)
    await db.commit()
    return _wh_out(w, await _count_bins(db, w.id))


async def delete_warehouse(db: AsyncSession, actor: User, warehouse_id: int, ip: str | None) -> None:
    w = await _get_warehouse(db, warehouse_id)
    n = await _count_bins(db, w.id)
    if n:
        raise ConflictError(f"Kho còn {n} vị trí kệ, hãy xóa các kệ trước")
    before = _snapshot(w)
    await db.delete(w)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Kho đang có lô tồn kho hoặc dữ liệu liên quan, hãy ngưng sử dụng thay vì xóa")
    await write_audit(db, user_id=actor.id, action="delete_warehouse", entity="warehouse",
                      entity_id=str(warehouse_id), before=before, ip=ip)
    await db.commit()


# ---------------- Kệ ----------------
async def list_bins(db: AsyncSession, warehouse_id: int) -> list[BinOut]:
    await _get_warehouse(db, warehouse_id)
    rows = (await db.scalars(select(Bin).where(Bin.warehouse_id == warehouse_id).order_by(Bin.code))).all()
    return [_bin_out(b) for b in rows]


async def create_bin(db: AsyncSession, actor: User, warehouse_id: int, body: BinIn, ip: str | None) -> BinOut:
    await _get_warehouse(db, warehouse_id)
    b = Bin(warehouse_id=warehouse_id, code=body.code.strip(), description=body.description,
            is_active=body.is_active)
    db.add(b)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError(f"Mã kệ đã tồn tại trong kho này: {body.code}")
    await write_audit(db, user_id=actor.id, action="create_bin", entity="bin",
                      entity_id=str(b.id), after=_snapshot(b), ip=ip)
    await db.commit()
    return _bin_out(b)


async def update_bin(db: AsyncSession, actor: User, warehouse_id: int, bin_id: int, body: BinIn,
                     ip: str | None) -> BinOut:
    b = await _get_bin(db, warehouse_id, bin_id)
    before = _snapshot(b)
    b.code, b.description, b.is_active = body.code.strip(), body.description, body.is_active
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError(f"Mã kệ đã tồn tại trong kho này: {body.code}")
    await write_audit(db, user_id=actor.id, action="update_bin", entity="bin",
                      entity_id=str(b.id), before=before, after=_snapshot(b), ip=ip)
    await db.commit()
    return _bin_out(b)


async def delete_bin(db: AsyncSession, actor: User, warehouse_id: int, bin_id: int, ip: str | None) -> None:
    b = await _get_bin(db, warehouse_id, bin_id)
    before = _snapshot(b)
    await db.delete(b)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Vị trí kệ đang có lô tồn kho hoặc dữ liệu liên quan, hãy ngưng sử dụng thay vì xóa")
    await write_audit(db, user_id=actor.id, action="delete_bin", entity="bin",
                      entity_id=str(bin_id), before=before, ip=ip)
    await db.commit()
