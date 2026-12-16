"""Ghi Audit Log co hash chain (SHA-256). Xem SRS 5.4 + FR-ERP-25."""
import hashlib
import json
from datetime import datetime, timezone

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AuditLog

GENESIS = "0" * 64


def _utc_iso(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat()


def compute_hash(prev_hash: str, *, user_id, action, entity, entity_id, before, after, ip, created_at) -> str:
    payload = json.dumps(
        {
            "user_id": user_id, "action": action, "entity": entity, "entity_id": entity_id,
            "before": before, "after": after, "ip": ip, "created_at": _utc_iso(created_at),
        },
        sort_keys=True, default=str, ensure_ascii=False,
    )
    return hashlib.sha256((prev_hash + payload).encode()).hexdigest()


async def write_audit(
    db: AsyncSession, *, user_id: int | None, action: str, entity: str,
    entity_id: str | None = None, before: dict | None = None, after: dict | None = None,
    ip: str | None = None,
) -> AuditLog:
    # Tranh 2 giao dich ghi cung luc lam dut chuoi (chi co tac dung tren PostgreSQL)
    if db.bind.dialect.name == "postgresql":
        await db.execute(text("SELECT pg_advisory_xact_lock(7001)"))
    prev = await db.scalar(select(AuditLog.hash).order_by(AuditLog.id.desc()).limit(1)) or GENESIS
    now = datetime.now(timezone.utc)
    h = compute_hash(prev, user_id=user_id, action=action, entity=entity, entity_id=entity_id,
                     before=before, after=after, ip=ip, created_at=now)
    row = AuditLog(user_id=user_id, action=action, entity=entity, entity_id=entity_id,
                   before=before, after=after, ip=ip, created_at=now, prev_hash=prev, hash=h)
    db.add(row)
    await db.flush()
    return row


async def verify_chain(db: AsyncSession) -> bool:
    prev = GENESIS
    rows = (await db.scalars(select(AuditLog).order_by(AuditLog.id))).all()
    for r in rows:
        expected = compute_hash(prev, user_id=r.user_id, action=r.action, entity=r.entity,
                                entity_id=r.entity_id, before=r.before, after=r.after,
                                ip=r.ip, created_at=r.created_at)
        if r.prev_hash != prev or r.hash != expected:
            return False
        prev = r.hash
    return True
