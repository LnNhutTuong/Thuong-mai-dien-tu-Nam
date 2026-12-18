from decimal import Decimal

from pydantic import BaseModel, Field, field_validator, model_validator


class FormulaItemIn(BaseModel):
    product_id: int = Field(gt=0)
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=6)


class SubstrateFormulaIn(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    base_bag_count: int = Field(gt=0)
    items: list[FormulaItemIn] = Field(min_length=1)

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Tên công thức không được để trống")
        return value

    @model_validator(mode="after")
    def unique_products(self):
        product_ids = [item.product_id for item in self.items]
        if len(product_ids) != len(set(product_ids)):
            raise ValueError("Mỗi hàng hóa chỉ được xuất hiện một lần trong công thức")
        return self


class FormulaItemOut(BaseModel):
    id: int
    product_id: int
    sku: str
    product_name: str
    unit: str
    quantity: Decimal
    position: int


class SubstrateFormulaOut(BaseModel):
    id: int
    name: str
    base_bag_count: int
    items: list[FormulaItemOut]


class FormulaProductOut(BaseModel):
    id: int
    sku: str
    name: str
    unit: str
    product_type: str
