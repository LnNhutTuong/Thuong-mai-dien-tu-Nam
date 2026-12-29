from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

AlertType = Literal[
    "co2_high", "ro_water_low", "mold_detected", "temperature_abnormal", "humidity_abnormal",
    "pressure_low", "other",
]
Source = Literal["thingsboard", "camera_ai"]
Severity = Literal["urgent", "normal"]

# Nhận cả mức cảnh báo của ThingsBoard để sau này nối vào không phải đổi code
_SEVERITY_ALIASES = {
    "urgent": "urgent", "critical": "urgent", "major": "urgent",
    "normal": "normal", "minor": "normal", "warning": "normal", "indeterminate": "normal",
}


class AlertIn(BaseModel):
    """Mẫu dữ liệu ThingsBoard / camera AI gửi vào webhook."""

    alert_type: AlertType
    location: str = Field(default="", max_length=100)
    value: float | None = Field(default=None, allow_inf_nan=False)
    unit: str | None = Field(default=None, max_length=20)
    severity: Severity | None = None
    message: str | None = Field(default=None, max_length=500)
    alarm_id: str | None = Field(default=None, max_length=100)
    source: Source = "thingsboard"

    @field_validator("severity", mode="before")
    @classmethod
    def _severity(cls, v):
        if isinstance(v, str):
            return _SEVERITY_ALIASES.get(v.strip().lower(), v)
        return v

    @field_validator("location")
    @classmethod
    def _location(cls, v):
        return " ".join(v.split())


class AlertResult(BaseModel):
    code: str
    created: bool   # False = gộp vào phiếu đang mở
    assignee_name: str | None
    due_at: datetime


class TaskOut(BaseModel):
    id: int
    code: str
    source: str
    alert_type: str
    severity: str
    location: str
    value: float | None
    unit: str | None
    message: str | None
    status: str
    assignee_id: int | None
    assignee_name: str | None
    due_at: datetime
    started_at: datetime | None
    closed_at: datetime | None
    result_note: str | None
    occurrences: int
    last_seen_at: datetime
    created_at: datetime


class TaskListOut(BaseModel):
    can_manage: bool
    can_simulate: bool
    can_claim: bool
    my_employee_id: int | None
    items: list[TaskOut]


class AssigneeOut(BaseModel):
    id: int
    name: str
    position: str
    on_duty: bool


class AssignIn(BaseModel):
    employee_id: int


class CloseIn(BaseModel):
    note: str = Field(max_length=500)

    @field_validator("note")
    @classmethod
    def _note(cls, v):
        v = v.strip()
        if not v:
            raise ValueError("Hãy ghi ngắn gọn kết quả hoặc lý do")
        return v
