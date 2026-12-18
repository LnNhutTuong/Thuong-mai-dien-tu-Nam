from enum import Enum

from pydantic import BaseModel, Field, field_validator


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
    category_id: int
    unit: str = Field(min_length=1, max_length=30)
    spec: str | None = Field(default=None, max_length=100)
    product_type: ProductType = ProductType.other
    is_active: bool = True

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
    category_id: int
    category_name: str
    unit: str
    spec: str | None
    product_type: ProductType
    is_active: bool
