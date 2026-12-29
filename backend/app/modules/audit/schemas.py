from datetime import datetime

from pydantic import BaseModel


class AuditItem(BaseModel):
    id: int
    created_at: datetime
    user_id: int | None
    user_name: str | None
    user_email: str | None
    action: str
    action_label: str
    entity: str
    entity_label: str
    entity_id: str | None
    ip: str | None
    before: dict | None
    after: dict | None


class AuditPage(BaseModel):
    items: list[AuditItem]
    total: int
    page: int
    page_size: int


class ActionOption(BaseModel):
    code: str
    label: str


class ActorOption(BaseModel):
    id: int
    name: str
    email: str


class AuditFilters(BaseModel):
    actors: list[ActorOption]
    actions: list[ActionOption]


class ChainCheck(BaseModel):
    ok: bool
    checked: int
    broken_id: int | None
    checked_at: datetime
