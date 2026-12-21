from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


class OrderItemIn(BaseModel):
    product_id: int = Field(gt=0)
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=6)
    unit_price: Decimal = Field(default=Decimal("0"), ge=0, max_digits=14, decimal_places=2)


class OrderIn(BaseModel):
    order_type: Literal["b2c", "b2b"] = "b2c"
    customer_name: str = Field(min_length=1, max_length=255)
    customer_phone: str | None = Field(default=None, max_length=30)
    shipping_address: str | None = Field(default=None, max_length=500)
    note: str | None = Field(default=None, max_length=1000)
    items: list[OrderItemIn] = Field(min_length=1)

    @field_validator("customer_name")
    @classmethod
    def customer_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Tên khách hàng không được để trống")
        return value

    @model_validator(mode="after")
    def unique_products(self):
        pids = [item.product_id for item in self.items]
        if len(pids) != len(set(pids)):
            raise ValueError("Mỗi hàng hóa chỉ được xuất hiện một lần trong đơn hàng")
        return self


class OrderActionIn(BaseModel):
    note: str | None = Field(default=None, max_length=500)


class OrderLotAllocationOut(BaseModel):
    id: int
    lot_id: int
    lot_code: str
    quantity: Decimal
    status: str


class OrderItemOut(BaseModel):
    id: int
    product_id: int
    sku: str
    product_name: str
    unit: str
    quantity: Decimal
    unit_price: Decimal
    line_total: Decimal
    position: int
    allocations: list[OrderLotAllocationOut]


class OrderOut(BaseModel):
    id: int
    order_code: str
    order_type: str
    order_type_label: str
    status: str
    status_label: str
    customer_name: str
    customer_phone: str | None
    shipping_address: str | None
    total_amount: Decimal
    note: str | None
    created_by_id: int
    confirmed_by_id: int | None
    confirmed_at: datetime | None
    shipped_at: datetime | None
    completed_at: datetime | None
    cancelled_at: datetime | None
    created_at: datetime
    updated_at: datetime
    items: list[OrderItemOut]


class OrderProductOption(BaseModel):
    id: int
    sku: str
    name: str
    unit: str
    available_quantity: Decimal
