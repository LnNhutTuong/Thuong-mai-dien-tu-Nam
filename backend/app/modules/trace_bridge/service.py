"""FR-ERP-22: đẩy hồ sơ lô đã chốt sản lượng sang Dự án 3, theo dõi trạng thái NBC-Trace.

Dự án 3 chưa chốt API: định dạng hồ sơ do Dự án 2 đề xuất. Chưa cấu hình TRACE_BATCH_SYNC_URL thì
chạy giả lập (ghi nhận là đã gửi nhưng đánh dấu rõ, không có gì rời khỏi hệ thống).
"""
import hmac
from datetime import datetime, timezone

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import (
    ForbiddenError,
    NotFoundError,
    ServiceUnavailableError,
    UnauthorizedError,
    UnprocessableError,
)
from app.core.locks import get_for_update
from app.modules.audit.service import write_audit
from app.modules.batches.models import ProductionBatch
from app.modules.trace_bridge.models import BatchTraceSync
from app.modules.trace_bridge.profile import build_profiles, profile_hash
from app.modules.trace_bridge.schemas import (
    NbcStatusIn,
    TraceBatchOut,
    TraceListOut,
    TraceProfileOut,
)
from app.modules.users.models import User

SEND_TIMEOUT_SECONDS = 5.0
NBC_STATUSES = ("pending", "synced", "rejected")


def _url() -> str:
    return settings.trace_batch_sync_url.strip()


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def check_webhook_key(key: str | None) -> None:
    expected = settings.trace_webhook_key.strip()
    if not expected:
        raise ServiceUnavailableError("Chưa cấu hình TRACE_WEBHOOK_KEY nên chưa nhận trạng thái")
    if not key or not hmac.compare_digest(key.encode(), expected.encode()):
        raise UnauthorizedError("Khóa gửi trạng thái không đúng")


async def _out(db: AsyncSession, batches: list[ProductionBatch]) -> list[TraceBatchOut]:
    profiles = await build_profiles(db, batches)
    syncs = {
        s.batch_id: s for s in await db.scalars(
            select(BatchTraceSync)
            .where(BatchTraceSync.batch_id.in_([b.id for b in batches]))
            .execution_options(populate_existing=True)
        )
    }
    sender_ids = {s.sent_by_id for s in syncs.values() if s.sent_by_id}
    senders = dict((await db.execute(select(User.id, User.full_name).where(User.id.in_(sender_ids)))).all())

    rows = []
    for batch in batches:
        profile, blocker = profiles[batch.id]
        sync = syncs.get(batch.id)
        if sync is None or sync.sent_hash is None:
            state = "failed" if sync and sync.last_error else "not_sent"
        else:
            # lần gửi giả lập không tới đâu cả, nên khi đã nối Dự án 3 thì phải gửi lại
            current = sync.sent_hash == profile_hash(profile) and not (sync.simulated and _url())
            state = "sent" if current else "outdated"
        rows.append(TraceBatchOut(
            batch_id=batch.id,
            batch_code=batch.batch_code,
            formula_name=batch.formula_name,
            dry_yield_kg=profile["dry_yield_kg"],
            finished_lot_count=len(profile["finished_lots"]),
            blocker=blocker,
            state=state,
            simulated=bool(sync and sync.simulated),
            sent_at=sync.sent_at if sync else None,
            sent_by_name=senders.get(sync.sent_by_id) if sync else None,
            error=sync.last_error if sync else None,
            nbc_status=sync.nbc_status if sync else None,
            nbc_receipt_id=sync.nbc_receipt_id if sync else None,
            nbc_message=sync.nbc_message if sync else None,
            nbc_updated_at=sync.nbc_updated_at if sync else None,
        ))
    return rows


async def list_batches(db: AsyncSession, can_send: bool) -> TraceListOut:
    batches = list(await db.scalars(select(ProductionBatch).order_by(ProductionBatch.batch_code.desc())))
    return TraceListOut(
        configured=bool(_url()), can_send=can_send, can_simulate=can_send and settings.seed_dev_users and not _url(),
        items=await _out(db, batches),
    )


async def get_profile(db: AsyncSession, batch_id: int) -> TraceProfileOut:
    batch = await db.get(ProductionBatch, batch_id)
    if not batch:
        raise NotFoundError("Không tìm thấy lô sản xuất")
    profile, blocker = (await build_profiles(db, [batch]))[batch.id]
    return TraceProfileOut(batch_code=batch.batch_code, blocker=blocker, profile=profile)


async def _locked_sync(db: AsyncSession, batch_id: int) -> tuple[ProductionBatch, BatchTraceSync]:
    """Khóa lô rồi mới đọc hoặc tạo dòng trạng thái, để hai lượt cùng lúc không tạo hai dòng."""
    batch = await get_for_update(db, ProductionBatch, batch_id)
    if not batch:
        raise NotFoundError("Không tìm thấy lô sản xuất")
    sync = await db.scalar(
        select(BatchTraceSync)
        .where(BatchTraceSync.batch_id == batch.id)
        .execution_options(populate_existing=True)
    )
    if sync is None:
        sync = BatchTraceSync(batch_id=batch.id, simulated=False)
        db.add(sync)
    return batch, sync


async def _post(profile: dict) -> tuple[str | None, dict]:
    """Trả về (câu lỗi hoặc None, phần NBC-Trace Dự án 3 trả lời nếu có)."""
    headers = {"Authorization": f"Bearer {settings.trace_sync_token}"} if settings.trace_sync_token else {}
    try:
        async with httpx.AsyncClient(timeout=SEND_TIMEOUT_SECONDS) as http:
            response = await http.post(_url(), json=profile, headers=headers)
    except (httpx.HTTPError, httpx.InvalidURL):
        return "Không kết nối được tới Dự án 3", {}
    if not response.is_success:
        return f"Dự án 3 từ chối (mã {response.status_code})", {}
    try:
        body = response.json()
    except ValueError:
        return None, {}
    return None, body if isinstance(body, dict) else {}


async def send_batch(db: AsyncSession, actor: User, batch_id: int, ip: str | None) -> TraceBatchOut:
    batch = await db.get(ProductionBatch, batch_id)
    if not batch:
        raise NotFoundError("Không tìm thấy lô sản xuất")
    profile, blocker = (await build_profiles(db, [batch]))[batch.id]
    if blocker:
        raise UnprocessableError(f"Lô {batch.batch_code} chưa chốt sản lượng: {blocker}")

    started = datetime.now(timezone.utc)
    simulated = not _url()
    await db.commit()   # không giữ transaction mở trong lúc chờ mạng
    error, reply = (None, {}) if simulated else await _post(profile)

    batch, sync = await _locked_sync(db, batch_id)
    sync.last_error = error
    if error is None:
        sync.sent_at = datetime.now(timezone.utc)
        sync.sent_by_id = actor.id
        sync.sent_hash = profile_hash(profile)
        sync.simulated = simulated
        # trạng thái NBC cũ thuộc hồ sơ trước; giữ lại nếu Dự án 3 đã báo về ngay trong lúc đang gửi
        if sync.nbc_updated_at is None or _aware(sync.nbc_updated_at) < started:
            status = reply.get("nbc_status")
            sync.nbc_status = status if status in NBC_STATUSES else None
            receipt = reply.get("nbc_receipt_id")
            sync.nbc_receipt_id = str(receipt)[:100] if receipt and sync.nbc_status else None
            sync.nbc_message = None
            sync.nbc_updated_at = datetime.now(timezone.utc) if sync.nbc_status else None
    await db.flush()
    await write_audit(
        db, user_id=actor.id, action="send_batch_trace" if error is None else "send_batch_trace_failed",
        entity="production_batch", entity_id=str(batch.id),
        after={"batch_code": batch.batch_code, "simulated": simulated,
               "profile_hash": profile_hash(profile), "error": error},
        ip=ip,
    )
    await db.commit()
    return (await _out(db, [batch]))[0]


async def receive_nbc_status(db: AsyncSession, body: NbcStatusIn, ip: str | None) -> None:
    batch_id = await db.scalar(select(ProductionBatch.id).where(ProductionBatch.batch_code == body.batch_code))
    if batch_id is None:
        raise NotFoundError(f"Không tìm thấy lô {body.batch_code}")
    batch, sync = await _locked_sync(db, batch_id)
    before = {"nbc_status": sync.nbc_status, "nbc_receipt_id": sync.nbc_receipt_id}
    sync.nbc_status = body.status
    sync.nbc_receipt_id = body.receipt_id
    sync.nbc_message = body.message
    sync.nbc_updated_at = datetime.now(timezone.utc)
    await db.flush()
    await write_audit(
        db, user_id=None, action="nbc_trace_status", entity="production_batch", entity_id=str(batch.id),
        before=before, after={"nbc_status": body.status, "nbc_receipt_id": body.receipt_id}, ip=ip,
    )
    await db.commit()


async def simulate_nbc_status(
    db: AsyncSession, actor: User, batch_id: int, status: str, ip: str | None
) -> TraceBatchOut:
    """Đóng vai Dự án 3 báo trạng thái về, chỉ dùng khi chưa nối thật."""
    # SEED_DEV_USERS chỉ bật ở máy phát triển: chạy thật thì không cho tạo trạng thái giả
    if not settings.seed_dev_users:
        raise ForbiddenError("Giả lập phản hồi chỉ dùng khi chạy thử")
    if _url():
        raise UnprocessableError("Đã nối Dự án 3 nên không giả lập được trạng thái")
    batch, sync = await _locked_sync(db, batch_id)
    if sync.sent_hash is None or not sync.simulated:
        raise UnprocessableError("Chỉ giả lập được cho lô đã gửi giả lập")
    before = {"nbc_status": sync.nbc_status}
    sync.nbc_status = status
    sync.nbc_receipt_id = f"GIA-LAP-{batch.batch_code}" if status == "synced" else None
    sync.nbc_message = "Phản hồi giả lập: thiếu thông tin cơ sở" if status == "rejected" else None
    sync.nbc_updated_at = datetime.now(timezone.utc)
    await db.flush()
    await write_audit(
        db, user_id=actor.id, action="simulate_nbc_status", entity="production_batch",
        entity_id=str(batch.id), before=before, after={"nbc_status": status, "simulated": True}, ip=ip,
    )
    await db.commit()
    return (await _out(db, [batch]))[0]
