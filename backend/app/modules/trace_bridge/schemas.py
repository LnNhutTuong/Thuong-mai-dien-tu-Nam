from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

NbcStatus = Literal["pending", "synced", "rejected"]
# not_sent: chưa gửi; failed: gửi lỗi, chưa lần nào thành công; outdated: hồ sơ đã đổi sau khi gửi
TraceState = Literal["not_sent", "failed", "sent", "outdated"]


class TraceBatchOut(BaseModel):
    batch_id: int
    batch_code: str
    formula_name: str
    dry_yield_kg: str | None
    finished_lot_count: int
    blocker: str | None          # lý do chưa được gửi (lô chưa chốt sản lượng)
    state: TraceState
    simulated: bool
    sent_at: datetime | None
    sent_by_name: str | None
    error: str | None
    nbc_status: NbcStatus | None
    nbc_receipt_id: str | None
    nbc_message: str | None
    nbc_updated_at: datetime | None


class TraceListOut(BaseModel):
    configured: bool             # đã có địa chỉ Dự án 3 chưa; chưa thì gửi là giả lập
    can_send: bool
    can_simulate: bool           # máy phát triển và chưa nối Dự án 3 thì được giả lập phản hồi NBC-Trace
    items: list[TraceBatchOut]


class TraceProfileOut(BaseModel):
    batch_code: str
    blocker: str | None
    profile: dict[str, Any]      # đúng nội dung sẽ gửi sang Dự án 3


class NbcStatusIn(BaseModel):
    batch_code: str = Field(min_length=1, max_length=30)
    status: NbcStatus
    receipt_id: str | None = Field(default=None, max_length=100)
    message: str | None = Field(default=None, max_length=300)

    @field_validator("batch_code", "receipt_id", "message", mode="before")
    @classmethod
    def _strip(cls, v):
        return v.strip() or None if isinstance(v, str) else v


class NbcSimulateIn(BaseModel):
    status: NbcStatus
