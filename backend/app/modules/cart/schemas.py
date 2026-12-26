from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field


class CartItemAddIn(BaseModel):
    variant_id: int
    quantity: int = Field(default=1, ge=1, le=999)


class CartItemUpdateIn(BaseModel):
    quantity: int = Field(ge=0, le=999)


class CartMergeIn(BaseModel):
    session_id: str = Field(min_length=4, max_length=64)


class CartReserveIn(BaseModel):
    item_ids: list[int] | None = Field(default=None)


class CartItemOut(BaseModel):
    id: int
    variant_id: int
    product_id: int
    ecom_product_id: int
    slug: str
    name: str
    pack_label: str
    sku: str
    image: str | None = None
    is_combo: bool
    unit_price: Decimal
    quantity: int
    line_total: Decimal


class CartOut(BaseModel):
    session_id: str | None = None
    customer_id: int | None = None
    total_items: int
    subtotal: Decimal
    items: list[CartItemOut] = Field(default_factory=list)


class ReservedAllocationOut(BaseModel):
    id: int
    variant_id: int
    product_id: int
    sku: str
    lot_id: int
    lot_code: str
    quantity: Decimal
    expires_at: datetime


class CartReserveOut(BaseModel):
    reservation_token: str
    expires_at: datetime
    ttl_seconds: int
    allocations: list[ReservedAllocationOut] = Field(default_factory=list)


class ReleaseExpiredOut(BaseModel):
    released_count: int
