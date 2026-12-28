"""Mã thùng SSCC cho lô thành phẩm và gửi sang truy xuất nguồn gốc (FR-ERP-09)."""
from datetime import datetime, timezone
from decimal import ROUND_CEILING, Decimal

import httpx
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import ConflictError, NotFoundError, UnprocessableError
from app.core.locks import get_for_update
from app.modules.audit.service import write_audit
from app.modules.batches.models import ProductionBatch
from app.modules.inventory.models import InventoryLot, LotCarton
from app.modules.inventory.schemas import LotCartonOut, LotCartonsOut
from app.modules.products.models import Product
from app.modules.users.models import User

# chưa đăng ký mã doanh nghiệp GS1 thì dùng dãy này và báo rõ là mã thử nghiệm
TEST_PREFIX = "893000000"
EXTENSION_DIGIT = "0"
MAX_CARTONS = 1000
SYNC_TIMEOUT_SECONDS = 5.0


def gs1_check_digit(digits: str) -> str:
    total = sum(int(d) * (3 if i % 2 == 0 else 1) for i, d in enumerate(reversed(digits)))
    return str((10 - total % 10) % 10)


def build_sscc(prefix: str, serial: int) -> str:
    """SSCC-18 = 1 số mở rộng + mã doanh nghiệp + số thứ tự (đủ 17 số) + số kiểm tra."""
    width = 16 - len(prefix)
    if serial >= 10**width:
        raise UnprocessableError("Đã hết dải mã thùng của mã doanh nghiệp này")
    body = f"{EXTENSION_DIGIT}{prefix}{serial:0{width}d}"
    return body + gs1_check_digit(body)


async def _load(db: AsyncSession, lot_id: int, *, lock: bool) -> tuple[InventoryLot, Product]:
    lot = await (get_for_update(db, InventoryLot, lot_id) if lock else db.get(InventoryLot, lot_id))
    if not lot:
        raise NotFoundError("Không tìm thấy lô tồn kho")
    product = await db.get(Product, lot.product_id)
    if not product or product.product_type != "finished_good":
        raise UnprocessableError("Chỉ lô thành phẩm mới có mã thùng")
    return lot, product


async def _cartons(db: AsyncSession, lot_id: int) -> list[LotCarton]:
    return list(await db.scalars(
        select(LotCarton).where(LotCarton.lot_id == lot_id).order_by(LotCarton.seq)
    ))


async def _batch_code(db: AsyncSession, lot: InventoryLot) -> str | None:
    if lot.production_batch_id is None:
        return None
    batch = await db.get(ProductionBatch, lot.production_batch_id)
    return batch.batch_code if batch else None


def _is_test(cartons: list[LotCarton]) -> bool:
    return any(c.sscc[1:].startswith(TEST_PREFIX) for c in cartons)


async def get_lot_cartons(db: AsyncSession, lot_id: int, sync_error: str | None = None) -> LotCartonsOut:
    lot, product = await _load(db, lot_id, lock=False)
    cartons = await _cartons(db, lot.id)
    return LotCartonsOut(
        lot_code=lot.lot_code,
        batch_code=await _batch_code(db, lot),
        unit=product.unit,
        initial_quantity=lot.initial_quantity,
        cartons=[LotCartonOut(sscc=c.sscc, seq=c.seq, quantity=c.quantity) for c in cartons],
        test_codes=_is_test(cartons) if cartons else not settings.sscc_company_prefix,
        # hàng đã rời kho thì thùng đã dán mã, không tạo lại hay xóa được nữa
        editable=lot.quantity_on_hand == lot.initial_quantity,
        sync_configured=bool(settings.trace_sync_url),
        synced_at=lot.trace_synced_at,
        sync_error=sync_error,
    )


async def create_lot_cartons(
    db: AsyncSession, actor: User, lot_id: int, units_per_carton: Decimal, ip: str | None
) -> LotCartonsOut:
    # khóa lô để hai người bấm cùng lúc không sinh hai bộ mã
    lot, _ = await _load(db, lot_id, lock=True)
    if await _cartons(db, lot.id):
        raise ConflictError(f"Lô {lot.lot_code} đã có mã thùng")
    missing = [
        label for label, value in (
            ("lô sản xuất", lot.production_batch_id),
            ("ngày sản xuất", lot.mfg_date),
            ("hạn sử dụng", lot.expiry_date),
        ) if value is None
    ]
    if missing:
        raise UnprocessableError(f"Lô {lot.lot_code} chưa có {', '.join(missing)}")
    if lot.quantity_on_hand != lot.initial_quantity:
        raise ConflictError(f"Lô {lot.lot_code} đã xuất kho một phần, không tạo mã thùng được nữa")

    count = int((lot.initial_quantity / units_per_carton).to_integral_value(rounding=ROUND_CEILING))
    if count > MAX_CARTONS:
        raise UnprocessableError(f"Cách chia này ra {count} thùng, tối đa {MAX_CARTONS} thùng cho một lô")

    remaining = lot.initial_quantity
    cartons = []
    for seq in range(1, count + 1):
        quantity = min(units_per_carton, remaining)   # thùng cuối có thể lẻ
        remaining -= quantity
        cartons.append(LotCarton(lot_id=lot.id, seq=seq, quantity=quantity))
    db.add_all(cartons)
    await db.flush()
    prefix = settings.sscc_company_prefix or TEST_PREFIX
    for carton in cartons:
        carton.sscc = build_sscc(prefix, carton.id)
    lot.trace_synced_at = None
    await db.flush()
    await write_audit(
        db, user_id=actor.id, action="create_lot_cartons", entity="inventory_lot", entity_id=str(lot.id),
        after={"lot_code": lot.lot_code, "units_per_carton": str(units_per_carton),
               "cartons": count, "first_sscc": cartons[0].sscc, "last_sscc": cartons[-1].sscc},
        ip=ip,
    )
    await db.commit()

    # gửi sau khi đã lưu: Dự án 3 lỗi hay chậm không làm mất mã thùng vừa tạo
    sync_error = await _send_to_trace(db, actor, lot_id, ip) if settings.trace_sync_url else None
    return await get_lot_cartons(db, lot_id, sync_error)


async def delete_lot_cartons(db: AsyncSession, actor: User, lot_id: int, ip: str | None) -> LotCartonsOut:
    lot, _ = await _load(db, lot_id, lock=True)
    cartons = await _cartons(db, lot.id)
    if not cartons:
        raise ConflictError(f"Lô {lot.lot_code} chưa có mã thùng")
    if lot.quantity_on_hand != lot.initial_quantity:
        raise ConflictError(f"Lô {lot.lot_code} đã xuất kho một phần, không xóa được mã thùng")
    before = {"lot_code": lot.lot_code, "sscc": [c.sscc for c in cartons],
              "synced_at": lot.trace_synced_at.isoformat() if lot.trace_synced_at else None}
    await db.execute(delete(LotCarton).where(LotCarton.lot_id == lot.id))
    lot.trace_synced_at = None
    await db.flush()
    await write_audit(
        db, user_id=actor.id, action="delete_lot_cartons", entity="inventory_lot", entity_id=str(lot.id),
        before=before, ip=ip,
    )
    await db.commit()
    return await get_lot_cartons(db, lot_id)


async def sync_lot_cartons(db: AsyncSession, actor: User, lot_id: int, ip: str | None) -> LotCartonsOut:
    lot, _ = await _load(db, lot_id, lock=False)
    if not settings.trace_sync_url:
        raise UnprocessableError("Chưa cấu hình địa chỉ nhận của Dự án 3 (TRACE_SYNC_URL)")
    if not await _cartons(db, lot.id):
        raise ConflictError(f"Lô {lot.lot_code} chưa có mã thùng")
    sync_error = await _send_to_trace(db, actor, lot_id, ip)
    return await get_lot_cartons(db, lot_id, sync_error)


async def _send_to_trace(db: AsyncSession, actor: User, lot_id: int, ip: str | None) -> str | None:
    """Gửi cả lô trong một lần gọi. Trả về câu lỗi nếu Dự án 3 chưa nhận."""
    lot, product = await _load(db, lot_id, lock=False)
    cartons = await _cartons(db, lot.id)
    # định dạng tạm do Dự án 2 đặt, chỉnh lại khi Dự án 3 chốt API
    payload = {
        "lot_code": lot.lot_code,
        "batch_code": await _batch_code(db, lot),
        "sku": product.sku,
        "gtin": product.gtin,
        "product_name": product.name,
        "unit": product.unit,
        "quantity": str(lot.initial_quantity),
        "mfg_date": lot.mfg_date.isoformat() if lot.mfg_date else None,
        "expiry_date": lot.expiry_date.isoformat() if lot.expiry_date else None,
        "test_codes": _is_test(cartons),
        "cartons": [{"sscc": c.sscc, "seq": c.seq, "quantity": str(c.quantity)} for c in cartons],
    }
    headers = {"Authorization": f"Bearer {settings.trace_sync_token}"} if settings.trace_sync_token else {}
    await db.commit()   # không giữ transaction mở trong lúc chờ mạng
    try:
        async with httpx.AsyncClient(timeout=SYNC_TIMEOUT_SECONDS) as http:
            response = await http.post(settings.trace_sync_url, json=payload, headers=headers)
    except (httpx.HTTPError, httpx.InvalidURL):
        return "Không kết nối được tới Dự án 3"
    if not response.is_success:
        return f"Dự án 3 từ chối (mã {response.status_code})"

    lot = await get_for_update(db, InventoryLot, lot_id)
    current = [c.sscc for c in await _cartons(db, lot_id)]
    # trong lúc chờ, mã thùng có thể đã bị xóa, tạo lại, hoặc lô bị sửa ngày
    if (
        lot is None
        or current != [c["sscc"] for c in payload["cartons"]]
        or (lot.mfg_date.isoformat(), lot.expiry_date.isoformat()) != (payload["mfg_date"], payload["expiry_date"])
    ):
        await db.rollback()
        return "Lô đã thay đổi trong lúc gửi, hãy gửi lại"
    lot.trace_synced_at = datetime.now(timezone.utc)
    await write_audit(
        db, user_id=actor.id, action="sync_lot_cartons", entity="inventory_lot", entity_id=str(lot.id),
        after={"lot_code": lot.lot_code, "cartons": len(current)}, ip=ip,
    )
    await db.commit()
    return None
