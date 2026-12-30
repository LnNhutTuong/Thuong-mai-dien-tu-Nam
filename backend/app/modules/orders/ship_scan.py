"""FR-ERP-10: quét mã hộp/thùng để xác nhận xuất đúng lô đã chỉ định theo FEFO."""

import re
from datetime import UTC, datetime
from decimal import Decimal
from urllib.parse import unquote, urlsplit

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import NotFoundError, UnprocessableError
from app.core.locks import get_for_update
from app.modules.audit.service import write_audit
from app.modules.batches.models import ProductionBatch
from app.modules.inventory.models import InventoryLot, LotCarton
from app.modules.orders.models import Order, OrderLotAllocation
from app.modules.orders.schemas import ShipScanLotOut, ShipScanOut
from app.modules.products.models import Product
from app.modules.users.models import User
from app.modules.warehouses.models import Bin, Warehouse

SCANNABLE_STATUSES = ("confirmed", "paid")
# Đơn thanh toán online đã trừ tồn (issued) nhưng hàng vẫn còn trong kho chờ lấy
_PICKABLE = ("reserved", "issued")


def parse_code(raw: str) -> tuple[str, str]:
    """Đổi chuỗi máy quét đọc được thành ("sscc", 18 số) hoặc ("code", mã lô / mã batch)."""
    # một số máy quét chèn mã nhận dạng loại mã vạch ở đầu, ví dụ ]C1
    text = re.sub(r"^\][A-Za-z]\d", "", raw.strip())
    if text.lower().startswith(("http://", "https://")):
        parts = [unquote(p) for p in urlsplit(text).path.split("/") if p]
        # GS1 Digital Link: /00/{sscc} hoặc /01/{gtin}/10/{lô}; còn lại lấy đoạn cuối (link truy xuất)
        for marker, kind in (("00", "sscc"), ("10", "code")):
            if marker in parts[:-1]:
                return kind, parts[parts.index(marker) + 1]
        return "code", parts[-1] if parts else text
    digits = re.sub(r"[()\s]", "", text)
    if digits.isascii() and digits.isdigit():
        if len(digits) == 20 and digits.startswith("00"):
            digits = digits[2:]
        if len(digits) == 18:
            return "sscc", digits
    return "code", text


async def _lots_of_code(db: AsyncSession, kind: str, value: str) -> dict[int, str]:
    """Các lô kho ứng với mã quét: {lot_id: lot_code}."""
    stmt = select(InventoryLot.id, InventoryLot.lot_code)
    if kind == "sscc":
        stmt = stmt.join(LotCarton, LotCarton.lot_id == InventoryLot.id).where(LotCarton.sscc == value)
    else:
        batch = select(ProductionBatch.id).where(func.upper(ProductionBatch.batch_code) == value.upper())
        stmt = stmt.where(
            (func.upper(InventoryLot.lot_code) == value.upper())
            | InventoryLot.production_batch_id.in_(batch)
        )
    return {lot_id: lot_code for lot_id, lot_code in (await db.execute(stmt)).all()}


async def _allocations(db: AsyncSession, order_id: int) -> list[OrderLotAllocation]:
    return list(
        (
            await db.scalars(
                select(OrderLotAllocation)
                .where(OrderLotAllocation.order_id == order_id, OrderLotAllocation.status.in_(_PICKABLE))
                .order_by(OrderLotAllocation.id)
            )
        ).all()
    )


async def scan_status(db: AsyncSession, order_id: int) -> ShipScanOut:
    if not await db.get(Order, order_id):
        raise NotFoundError("Không tìm thấy đơn hàng")
    rows = (
        await db.execute(
            select(OrderLotAllocation, InventoryLot, Product, Warehouse.name, Bin.code, ProductionBatch.batch_code)
            .join(InventoryLot, InventoryLot.id == OrderLotAllocation.lot_id)
            .join(Product, Product.id == InventoryLot.product_id)
            .join(Warehouse, Warehouse.id == InventoryLot.warehouse_id)
            .outerjoin(Bin, Bin.id == InventoryLot.bin_id)
            .outerjoin(ProductionBatch, ProductionBatch.id == InventoryLot.production_batch_id)
            .where(OrderLotAllocation.order_id == order_id, OrderLotAllocation.status.in_(_PICKABLE))
            .order_by(OrderLotAllocation.id)
        )
    ).all()
    lots: dict[int, ShipScanLotOut] = {}
    for alloc, lot, product, warehouse_name, bin_code, batch_code in rows:
        line = lots.get(lot.id)
        if line is None:
            lots[lot.id] = ShipScanLotOut(
                lot_id=lot.id,
                lot_code=lot.lot_code,
                batch_code=batch_code,
                expiry_date=lot.expiry_date,
                warehouse_name=warehouse_name,
                bin_code=bin_code,
                sku=product.sku,
                product_name=product.name,
                unit=product.unit,
                quantity=alloc.quantity,
                scanned_at=alloc.scanned_at,
                scanned_code=alloc.scanned_code,
            )
            continue
        line.quantity += Decimal(alloc.quantity)
        # một phân bổ của lô chưa quét thì lô đó chưa được xác nhận
        if alloc.scanned_at is None:
            line.scanned_at = line.scanned_code = None
    return ShipScanOut(
        required=settings.require_ship_scan,
        complete=bool(lots) and all(line.scanned_at for line in lots.values()),
        lots=list(lots.values()),
    )


async def scan_code(db: AsyncSession, actor: User, order_id: int, raw: str, ip: str | None) -> ShipScanOut:
    # khóa đơn: không cho quét chen vào giữa lúc người khác đang xuất kho
    order = await get_for_update(db, Order, order_id)
    if not order:
        raise NotFoundError("Không tìm thấy đơn hàng")
    if order.status not in SCANNABLE_STATUSES:
        raise UnprocessableError("Chỉ quét mã cho đơn Đã xác nhận hoặc Đã thanh toán, chưa xuất kho")

    kind, value = parse_code(raw)
    found = await _lots_of_code(db, kind, value) if value else {}
    if not found:
        what = "mã thùng" if kind == "sscc" else "mã lô, mã batch"
        raise UnprocessableError(f"Không tìm thấy {what} “{value[:60]}” trong hệ thống")

    allocations = await _allocations(db, order.id)
    matched = [a for a in allocations if a.lot_id in found]
    if not matched:
        needed = ", ".join(sorted({a.lot_code for a in allocations})) or "chưa giữ lô nào"
        scanned = ", ".join(sorted(found.values())[:3])
        raise UnprocessableError(
            f"Sai lô: mã này thuộc lô {scanned}. Đơn {order.order_code} phải lấy lô {needed}"
        )

    now = datetime.now(UTC)
    for alloc in matched:
        alloc.scanned_at = now
        alloc.scanned_code = raw.strip()[:200]
    await db.flush()
    await write_audit(
        db,
        user_id=actor.id,
        action="scan_ship_code",
        entity="order",
        entity_id=str(order.id),
        after={"code": raw.strip()[:200], "lots": sorted({a.lot_code for a in matched})},
        ip=ip,
    )
    await db.commit()
    return await scan_status(db, order.id)


async def require_ship_scan(db: AsyncSession, order_id: int) -> None:
    """Gọi trước khi xuất kho giao đơn. Không làm gì nếu REQUIRE_SHIP_SCAN tắt."""
    if not settings.require_ship_scan:
        return
    missing = sorted({a.lot_code for a in await _allocations(db, order_id) if a.scanned_at is None})
    if missing:
        raise UnprocessableError(
            f"Chưa quét mã xác nhận lô {', '.join(missing)}. Quét mã hộp/thùng trong chi tiết đơn rồi xuất lại"
        )

