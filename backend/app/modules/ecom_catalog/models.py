from decimal import Decimal
from typing import Any

from sqlalchemy import JSON, Boolean, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.base import Base, TimestampMixin


class EcomProduct(Base, TimestampMixin):
    """Sản phẩm hiển thị trên Storefront TMĐT (FR-EC-02), gắn với danh mục dùng chung P1/P2."""

    __tablename__ = "ecom_products"

    id: Mapped[int] = mapped_column(primary_key=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("product_categories.id", ondelete="RESTRICT"), index=True)
    name: Mapped[str] = mapped_column(String(255))
    slug: Mapped[str] = mapped_column(String(255), unique=True)
    short_desc: Mapped[str | None] = mapped_column(String(500), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    uses: Mapped[str | None] = mapped_column(String(500), nullable=True)  # công dụng chính để lọc đa tiêu chí
    usage_guide: Mapped[str | None] = mapped_column(Text, nullable=True)  # hướng dẫn pha trà / liều dùng (Sơ đồ 4)
    certifications: Mapped[list[str]] = mapped_column(JSON, default=list)  # vd: ["GACP-WHO", "Pasteur"]
    images: Mapped[list[str]] = mapped_column(JSON, default=list)
    is_combo: Mapped[bool] = mapped_column(Boolean, default=False)
    default_batch_code: Mapped[str | None] = mapped_column(String(50), nullable=True)
    seo_title: Mapped[str | None] = mapped_column(String(255), nullable=True)
    seo_desc: Mapped[str | None] = mapped_column(String(500), nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    is_published: Mapped[bool] = mapped_column(Boolean, default=True)


class ProductVariant(Base, TimestampMixin):
    """Biến thể quy cách đóng gói bán hàng (50g/100g/250g/Thùng 20 hộp), nối SKU kho `products.id`."""

    __tablename__ = "product_variants"
    __table_args__ = (UniqueConstraint("ecom_product_id", "pack_label"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    ecom_product_id: Mapped[int] = mapped_column(ForeignKey("ecom_products.id", ondelete="CASCADE"), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="RESTRICT"), index=True)
    pack_label: Mapped[str] = mapped_column(String(100))
    weight_grams: Mapped[int] = mapped_column(Integer, default=0)
    retail_price: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    compare_at_price: Mapped[Decimal | None] = mapped_column(Numeric(14, 2), nullable=True)
    b2b_tiers: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class ComboItem(Base, TimestampMixin):
    """Thành phần SKU của gói Combo dược liệu (FR-EC-04) để trừ tồn kho từng thành phần."""

    __tablename__ = "combo_items"
    __table_args__ = (UniqueConstraint("combo_product_id", "component_variant_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    combo_product_id: Mapped[int] = mapped_column(ForeignKey("ecom_products.id", ondelete="CASCADE"), index=True)
    component_variant_id: Mapped[int] = mapped_column(ForeignKey("product_variants.id", ondelete="RESTRICT"), index=True)
    quantity: Mapped[int] = mapped_column(Integer, default=1)
