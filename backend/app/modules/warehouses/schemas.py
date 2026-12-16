from enum import Enum

from pydantic import BaseModel, Field


class WarehouseKind(str, Enum):
    raw_material = "raw_material"              # Kho nguyên liệu (lõi ngô, mùn cưa, vật tư)
    packaging = "packaging"                    # Kho bao bì / tem
    finished_goods_cold = "finished_goods_cold"  # Kho thành phẩm lạnh
    defective = "defective"                    # Kho hàng lỗi / hủy


class WarehouseIn(BaseModel):
    code: str = Field(min_length=1, max_length=50)
    name: str = Field(min_length=1, max_length=255)
    kind: WarehouseKind
    description: str | None = Field(default=None, max_length=500)
    is_active: bool = True


class WarehouseOut(BaseModel):
    id: int
    code: str
    name: str
    kind: WarehouseKind
    description: str | None
    is_active: bool
    bin_count: int


class BinIn(BaseModel):
    code: str = Field(min_length=1, max_length=50)
    description: str | None = Field(default=None, max_length=500)
    is_active: bool = True


class BinOut(BaseModel):
    id: int
    warehouse_id: int
    code: str
    description: str | None
    is_active: bool
