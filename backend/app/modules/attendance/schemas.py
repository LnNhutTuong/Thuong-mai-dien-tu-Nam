import ipaddress
import re
from datetime import date, datetime, time
from typing import Literal

from pydantic import AwareDatetime, BaseModel, Field, field_validator, model_validator

ShiftCode = Literal["morning", "afternoon", "night"]


def parse_networks(value: str) -> list[ipaddress.IPv4Network | ipaddress.IPv6Network]:
    """"1.2.3.4, 192.168.1.0/24" -> danh sách mạng. Dải quá rộng bị từ chối để khỏi thành "cho tất cả"."""
    networks = []
    for part in re.split(r"[,;\s]+", value.strip()):
        if not part:
            continue
        try:
            network = ipaddress.ip_network(part, strict=False)
        except ValueError:
            raise ValueError(f"Địa chỉ Wi-Fi không hợp lệ: {part}")
        if network.prefixlen < (16 if network.version == 4 else 48):
            raise ValueError(f"Dải địa chỉ quá rộng: {part}")
        networks.append(network)
    return networks


class ShiftTime(BaseModel):
    start: time
    end: time

    @model_validator(mode="after")
    def not_empty(self):
        if self.start == self.end:
            raise ValueError("Giờ bắt đầu và kết thúc ca không được trùng nhau")
        return self


class SettingsIn(BaseModel):
    public_url: str | None = Field(default=None, max_length=255)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    radius_m: int = Field(ge=20, le=1000)
    wifi_networks: str = Field(default="", max_length=500)
    shift_times: dict[ShiftCode, ShiftTime]

    @field_validator("public_url", mode="before")
    @classmethod
    def clean_url(cls, value):
        value = (value or "").strip().rstrip("/")
        if value and not value.startswith(("http://", "https://")):
            raise ValueError("Địa chỉ trang web phải bắt đầu bằng http:// hoặc https://")
        return value or None

    @field_validator("wifi_networks")
    @classmethod
    def check_networks(cls, value: str) -> str:
        return ", ".join(str(n) for n in parse_networks(value))

    @model_validator(mode="after")
    def check(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Cần nhập đủ cả vĩ độ và kinh độ")
        if set(self.shift_times) != {"morning", "afternoon", "night"}:
            raise ValueError("Cần đủ giờ của ca sáng, chiều và đêm")
        return self


class ShiftTimeOut(BaseModel):
    start: str
    end: str


class SettingsOut(BaseModel):
    qr_token: str
    public_url: str | None
    latitude: float | None
    longitude: float | None
    radius_m: int
    wifi_networks: str
    shift_times: dict[str, ShiftTimeOut]
    your_ip: str | None   # IP máy chủ nhìn thấy, để khai Wi-Fi của trại


class AssignmentIn(BaseModel):
    employee_id: int = Field(gt=0)
    shift_code: ShiftCode
    date_from: date
    date_to: date | None = None
    note: str | None = Field(default=None, max_length=500)

    @field_validator("note", mode="before")
    @classmethod
    def blank(cls, value):
        return (value or "").strip() or None


class AssignResult(BaseModel):
    created: int
    skipped: int


class EmployeeBrief(BaseModel):
    id: int
    code: str
    full_name: str


class AssignmentOut(BaseModel):
    id: int
    employee_id: int
    employee_code: str
    employee_name: str
    work_date: date
    shift_code: str
    start_at: datetime
    end_at: datetime
    note: str | None
    attended: bool


class RecordOut(BaseModel):
    id: int
    employee_id: int
    employee_code: str
    employee_name: str
    work_date: date
    shift_code: str | None
    check_in_at: datetime
    check_out_at: datetime | None
    check_in_method: str
    check_in_distance_m: int | None
    check_out_method: str | None
    check_out_distance_m: int | None
    late_minutes: int | None
    early_minutes: int | None
    missing_checkout: bool
    note: str | None
    adjusted: bool


class _Times(BaseModel):
    check_in_at: AwareDatetime
    check_out_at: AwareDatetime | None = None
    note: str = Field(max_length=500)

    @field_validator("note")
    @classmethod
    def reason_required(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Phải ghi lý do khi nhập hoặc sửa công")
        return value

    @model_validator(mode="after")
    def in_order(self):
        if self.check_out_at:
            seconds = (self.check_out_at - self.check_in_at).total_seconds()
            if not 0 < seconds <= 24 * 3600:
                raise ValueError("Giờ ra phải sau giờ vào và không quá 24 giờ")
        return self


class RecordIn(_Times):
    employee_id: int = Field(gt=0)


class RecordUpdate(_Times):
    pass


class PunchIn(BaseModel):
    token: str = Field(min_length=1, max_length=100)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    accuracy: float | None = Field(default=None, ge=0)


class MeOut(BaseModel):
    employee: EmployeeBrief | None
    can_manage: bool
    open_record: RecordOut | None
    upcoming: list[AssignmentOut]
    recent: list[RecordOut]
