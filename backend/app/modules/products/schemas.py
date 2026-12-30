from decimal import Decimal
from enum import Enum

from pydantic import BaseModel, Field, field_validator, model_validator


class ProductType(str, Enum):
    substrate_material = "substrate_material"
    spawn_supply = "spawn_supply"
    finished_good = "finished_good"
    finished_packaging = "finished_packaging"
    other = "other"


class CategoryIn(BaseModel):
    code: str = Field(min_length=1, max_length=50)
    name: str = Field(min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=500)
    is_active: bool = True


class CategoryOut(BaseModel):
    id: int
    code: str
    name: str
    description: str | None
    is_active: bool
    product_count: int


class ProductIn(BaseModel):
    sku: str = Field(min_length=1, max_length=50)
    gtin: str | None = None
    name: str = Field(min_length=1, max_length=255)
    category_id: int | None = None
    unit: str = Field(min_length=1, max_length=30)
    spec: str | None = Field(default=None, max_length=100)
    product_type: ProductType = ProductType.other
    is_active: bool = True
    min_stock: Decimal | None = Field(default=None, ge=0, max_digits=18, decimal_places=6)

    @field_validator("gtin")
    @classmethod
    def _gtin(cls, v: str | None) -> str | None:
        # SRS FR-TR-02: GTIN-13/14. Chỉ kiểm tra là số và độ dài; chưa kiểm tra chữ số kiểm tra.
        if v is None or not v.strip():
            return None
        v = v.strip()
        if not v.isdigit() or len(v) not in (13, 14):
            raise ValueError("GTIN phải gồm 13 hoặc 14 chữ số")
        return v


class ProductOut(BaseModel):
    id: int
    sku: str
    gtin: str | None
    name: str
    category_id: int | None
    category_name: str | None
    unit: str
    spec: str | None
    product_type: ProductType
    is_active: bool
    min_stock: Decimal | None


class PackagingBomItemIn(BaseModel):
    product_id: int = Field(gt=0)
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=6)


class PackagingBomIn(BaseModel):
    product_id: int = Field(gt=0)
    base_quantity: int = Field(gt=0, le=100000)
    items: list[PackagingBomItemIn] = Field(min_length=1, max_length=50)

    @model_validator(mode="after")
    def unique_items(self):
        ids = [item.product_id for item in self.items]
        if len(ids) != len(set(ids)):
            raise ValueError("Mỗi loại bao bì chỉ được xuất hiện một lần trong BOM")
        return self


class PackagingBomItemOut(BaseModel):
    product_id: int
    sku: str
    product_name: str
    unit: str
    quantity: Decimal


class PackagingBomOut(BaseModel):
    id: int
    product_id: int
    sku: str
    product_name: str
    unit: str
    base_quantity: int
    items: list[PackagingBomItemOut]
