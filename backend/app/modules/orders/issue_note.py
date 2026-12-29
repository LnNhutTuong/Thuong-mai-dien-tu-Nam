"""FR-ERP-10: phiếu xuất kho của đơn. Chưa lập phiếu thì không xuất kho được."""

import hashlib
from datetime import UTC, datetime

from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.errors import NotFoundError, UnprocessableError
from app.core.locks import get_for_update
from app.modules.audit.service import write_audit
from app.modules.auth.deps import bearer, get_optional_user, has_permission
from app.modules.orders.models import Order, OrderIssueNote
from app.modules.orders.schemas import IssueNoteOut, ShipScanOut
from app.modules.orders.ship_scan import SCANNABLE_STATUSES, require_ship_scan, scan_status
from app.modules.users.models import User


def _note_no(order: Order) -> str:
    return "PXK-" + order.order_code.removeprefix("ORD-")


def _signature(scan: ShipScanOut) -> str:
    """Dấu vân tay của các lô và số lượng: đổi (ví dụ gộp đơn) thì phiếu cũ hết hiệu lực."""
    lots = sorted(f"{line.lot_id}:{line.quantity.normalize()}" for line in scan.lots)
    return hashlib.sha256("|".join(lots).encode()).hexdigest()


async def _row(db: AsyncSession, order_id: int) -> OrderIssueNote | None:
    return await db.scalar(select(OrderIssueNote).where(OrderIssueNote.order_id == order_id))


async def note_status(db: AsyncSession, order_id: int) -> IssueNoteOut:
    order = await db.get(Order, order_id)
    if not order:
        raise NotFoundError("Không tìm thấy đơn hàng")
    scan = await scan_status(db, order_id)
    row = await _row(db, order_id)
    issuer = await db.get(User, row.issued_by_id) if row and row.issued_by_id else None
    # đã xuất kho thì phiếu là chứng từ đã chốt, không còn xét cũ hay mới
    shipped = order.status in ("shipping", "completed")
    return IssueNoteOut(
        required=settings.require_issue_note,
        ready=bool(row) and (shipped or row.signature == _signature(scan)),
        note_no=_note_no(order),
        issued_at=row.issued_at if row else None,
        issued_by=issuer.full_name if issuer else None,
        lines=scan.lots,
    )


async def create_note(db: AsyncSession, actor: User, order_id: int, ip: str | None) -> IssueNoteOut:
    # khóa đơn: không cho lập phiếu chen vào giữa lúc người khác đang xuất kho
    order = await get_for_update(db, Order, order_id)
    if not order:
        raise NotFoundError("Không tìm thấy đơn hàng")
    if order.status not in SCANNABLE_STATUSES:
        raise UnprocessableError(
            "Chỉ lập phiếu xuất kho cho đơn Đã xác nhận hoặc Đã thanh toán, chưa xuất kho"
        )
    scan = await scan_status(db, order.id)
    if not scan.lots:
        raise UnprocessableError("Đơn hàng chưa có phân bổ giữ chỗ kho")
    await require_ship_scan(db, order.id)

    signature = _signature(scan)
    row = await _row(db, order.id)
    if row and row.signature == signature:
        return await note_status(db, order.id)  # in lại: giữ nguyên người lập và giờ lập
    if not row:
        row = OrderIssueNote(order_id=order.id)
        db.add(row)
    row.signature = signature
    row.issued_at = datetime.now(UTC)
    row.issued_by_id = actor.id
    await db.flush()
    await write_audit(
        db,
        user_id=actor.id,
        action="create_issue_note",
        entity="order",
        entity_id=str(order.id),
        after={"note_no": _note_no(order), "lots": [line.lot_code for line in scan.lots]},
        ip=ip,
    )
    await db.commit()
    return await note_status(db, order.id)


async def require_issue_note(db: AsyncSession, order_id: int) -> None:
    """Gọi trước khi xuất kho giao đơn. Không làm gì nếu REQUIRE_ISSUE_NOTE tắt."""
    if not settings.require_issue_note:
        return
    row = await _row(db, order_id)
    if not row or row.signature != _signature(await scan_status(db, order_id)):
        raise UnprocessableError(
            "Chưa lập phiếu xuất kho. Bấm “Lập phiếu xuất kho” trong chi tiết đơn rồi xuất lại"
        )


async def guard_carrier_shipment(request: Request, db: AsyncSession = Depends(get_db)) -> None:
    """Tạo vận đơn 3PL (module shipping) cũng xuất kho nên phải qua cùng các chốt quét mã và phiếu.

    Gắn từ api_router để không sửa module shipping, và chặn trước khi gọi API hãng vận chuyển.
    """
    order_id = request.path_params.get("order_id", "")
    if request.method != "POST" or not request.url.path.endswith("/create-shipment") or not order_id.isdigit():
        return
    # chưa đăng nhập hoặc thiếu quyền: để chính route trả 401/403, không lộ mã lô
    user = await get_optional_user(await bearer(request), db)
    if not user or not await has_permission(db, user, "ecom", "update"):
        return
    order = await db.get(Order, int(order_id))
    if order and order.status in SCANNABLE_STATUSES and not order.tracking_no:
        await require_ship_scan(db, order.id)
        await require_issue_note(db, order.id)
