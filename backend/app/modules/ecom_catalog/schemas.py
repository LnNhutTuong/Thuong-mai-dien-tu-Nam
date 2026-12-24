import re
from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

_SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


class EcomCategoryOut(BaseModel):
    """Danh mục dùng chung P1/P2 hiển thị trên Storefront (kế thừa product_categories)."""

    id: int
    code: str
    name: str
    description: str | None
    product_count: int


class B2bTierIn(BaseModel):
    """Mức giá sỉ bậc thang B2B theo số lượng tối thiểu."""

    min_qty: int = Field(ge=1)
    tier_1: Decimal = Field(gt=0)
    tier_2: Decimal | None = Field(default=None, gt=0)
    tier_3: Decimal | None = Field(default=None, gt=0)


class B2bTierOut(BaseModel):
    min_qty: int
    tier_1: Decimal
    tier_2: Decimal | None = None
    tier_3: Decimal | None = None


class VariantIn(BaseModel):
    """Tạo/cập nhật biến thể quy cách đóng gói (nối SKU kho products.id)."""

    product_id: int
    pack_label: str = Field(min_length=1, max_length=100)
    weight_grams: int = Field(default=0, ge=0)
    retail_price: Decimal = Field(gt=0)
    compare_at_price: Decimal | None = Field(default=None, gt=0)
    b2b_tiers: list[B2bTierIn] = Field(default_factory=list)
    is_active: bool = True

    @model_validator(mode="after")
    def _check_compare_price(self) -> "VariantIn":
        if self.compare_at_price is not None and self.compare_at_price < self.retail_price:
            raise ValueError("Giá gốc (compare_at_price) phải lớn hơn hoặc bằng giá bán lẻ")
        return self


class VariantUpdate(BaseModel):
    product_id: int | None = None
    pack_label: str | None = Field(default=None, min_length=1, max_length=100)
    weight_grams: int | None = Field(default=None, ge=0)
    retail_price: Decimal | None = Field(default=None, gt=0)
    compare_at_price: Decimal | None = Field(default=None, gt=0)
    b2b_tiers: list[B2bTierIn] | None = None
    is_active: bool | None = None


class VariantOut(BaseModel):
    id: int
    ecom_product_id: int
    product_id: int
    sku: str
    gtin: str | None
    unit: str
    pack_label: str
    weight_grams: int
    retail_price: Decimal
    compare_at_price: Decimal | None
    b2b_tiers: list[B2bTierOut]
    is_active: bool


class ComboItemIn(BaseModel):
    """Thành phần SKU trong gói Combo dược liệu."""

    component_variant_id: int
    quantity: int = Field(default=1, ge=1)


class ComboItemOut(BaseModel):
    id: int
    combo_product_id: int
    component_variant_id: int
    component_sku: str
    component_name: str
    pack_label: str
    quantity: int


class EcomProductIn(BaseModel):
    """Tạo sản phẩm hiển thị trên Storefront TMĐT (FR-EC-02)."""

    category_id: int
    name: str = Field(min_length=1, max_length=255)
    slug: str = Field(min_length=1, max_length=255)
    short_desc: str | None = Field(default=None, max_length=500)
    description: str | None = None
    uses: str | None = Field(default=None, max_length=500)
    usage_guide: str | None = None
    certifications: list[str] = Field(default_factory=list)
    images: list[str] = Field(default_factory=list)
    is_combo: bool = False
    default_batch_code: str | None = Field(default=None, max_length=50)
    seo_title: str | None = Field(default=None, max_length=255)
    seo_desc: str | None = Field(default=None, max_length=500)
    sort_order: int = 0
    is_published: bool = True

    @field_validator("slug")
    @classmethod
    def _validate_slug(cls, v: str) -> str:
        slug = v.strip().lower()
        if not _SLUG_RE.match(slug):
            raise ValueError("Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang (-)")
        return slug


class EcomProductUpdate(BaseModel):
    category_id: int | None = None
    name: str | None = Field(default=None, min_length=1, max_length=255)
    slug: str | None = Field(default=None, min_length=1, max_length=255)
    short_desc: str | None = Field(default=None, max_length=500)
    description: str | None = None
    uses: str | None = Field(default=None, max_length=500)
    usage_guide: str | None = None
    certifications: list[str] | None = None
    images: list[str] | None = None
    is_combo: bool | None = None
    default_batch_code: str | None = Field(default=None, max_length=50)
    seo_title: str | None = Field(default=None, max_length=255)
    seo_desc: str | None = Field(default=None, max_length=500)
    sort_order: int | None = None
    is_published: bool | None = None

    @field_validator("slug")
    @classmethod
    def _validate_slug(cls, v: str | None) -> str | None:
        if v is None:
            return None
        slug = v.strip().lower()
        if not _SLUG_RE.match(slug):
            raise ValueError("Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang (-)")
        return slug


class TraceabilityOut(BaseModel):
    """Lô đang xuất ưu tiên theo FEFO + đường dẫn hồ sơ TXNG (FR-EC-03)."""

    batch_code: str
    source: Literal["fefo", "default"]  # fefo: tra từ inventory_lots | default: lô mặc định khi hết tồn
    lot_code: str | None = None
    expiry_date: date | None = None
    available_quantity: Decimal | None = None  # tồn khả dụng (đang giữ - đã đặt) của các SKU thuộc sản phẩm
    trace_url: str


class EcomProductOut(BaseModel):
    id: int
    category_id: int
    category_code: str
    category_name: str
    name: str
    slug: str
    short_desc: str | None
    description: str | None
    uses: str | None
    usage_guide: str | None
    certifications: list[str]
    images: list[str]
    is_combo: bool
    default_batch_code: str | None
    seo_title: str | None
    seo_desc: str | None
    sort_order: int
    is_published: bool
    variants: list[VariantOut] = Field(default_factory=list)
    combo_items: list[ComboItemOut] = Field(default_factory=list)
    traceability: TraceabilityOut | None = None  # chỉ điền ở API chi tiết public


class EcomProductFilter(BaseModel):
    """Bộ lọc đa tiêu chí Storefront (FR-EC-02)."""

    category_id: int | None = None
    category_code: str | None = None
    uses: str | None = None
    certification: str | None = None
    weight_grams: int | None = Field(default=None, ge=0)
    min_price: Decimal | None = Field(default=None, ge=0)
    max_price: Decimal | None = Field(default=None, ge=0)
    in_stock_only: bool = False
    search: str | None = None
