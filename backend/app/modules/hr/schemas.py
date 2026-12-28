from datetime import date
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from app.core.phone import normalize_vn_phone

Position = Literal[
    "farm_manager", "farm_technician", "warehouse_keeper", "sales",
    "accountant_qc", "worker", "intern", "other",
]
CertificateType = Literal["food_safety", "gacp_who", "other"]
CertificateStatus = Literal["valid", "expiring", "expired"]


def _blank_to_none(value):
    if isinstance(value, str):
        value = value.strip()
    return value or None


class EmployeeIn(BaseModel):
    full_name: str = Field(min_length=1, max_length=255)
    phone: str | None = Field(default=None, max_length=30)
    email: EmailStr | None = None
    position: Position
    specialty: str | None = Field(default=None, max_length=255)
    start_date: date | None = None
    end_date: date | None = None
    note: str | None = Field(default=None, max_length=500)
    user_id: int | None = Field(default=None, gt=0)

    @field_validator("phone", "email", "specialty", "note", mode="before")
    @classmethod
    def blank(cls, value):
        return _blank_to_none(value)

    @field_validator("full_name")
    @classmethod
    def name_required(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Họ tên không được để trống")
        return value

    @field_validator("phone")
    @classmethod
    def vn_phone(cls, value: str | None) -> str | None:
        return normalize_vn_phone(value) if value else None

    @model_validator(mode="after")
    def dates_in_order(self):
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("Ngày nghỉ việc không được trước ngày vào làm")
        return self


class CertificateIn(BaseModel):
    cert_type: CertificateType
    name: str | None = Field(default=None, max_length=255)
    certificate_no: str | None = Field(default=None, max_length=100)
    issuer: str | None = Field(default=None, max_length=255)
    issued_date: date
    expiry_date: date | None = None
    note: str | None = Field(default=None, max_length=500)

    @field_validator("name", "certificate_no", "issuer", "note", mode="before")
    @classmethod
    def blank(cls, value):
        return _blank_to_none(value)

    @model_validator(mode="after")
    def check(self):
        if self.cert_type == "other" and not self.name:
            raise ValueError("Chứng chỉ loại khác phải ghi tên chứng chỉ")
        if self.expiry_date and self.expiry_date <= self.issued_date:
            raise ValueError("Ngày hết hạn phải sau ngày cấp")
        return self


class CertificateOut(BaseModel):
    id: int
    cert_type: str
    name: str | None
    certificate_no: str | None
    issuer: str | None
    issued_date: date
    expiry_date: date | None
    note: str | None
    status: CertificateStatus


class EmployeeOut(BaseModel):
    id: int
    code: str
    full_name: str
    phone: str | None
    email: str | None
    position: str
    specialty: str | None
    start_date: date | None
    end_date: date | None
    note: str | None
    is_active: bool
    user_id: int | None
    user_email: str | None
    user_role_name: str | None
    user_active: bool | None
    certificates: list[CertificateOut]


class AccountOptionOut(BaseModel):
    id: int
    email: str
    full_name: str
    role_name: str
    employee_id: int | None
