from decimal import Decimal

from sqlalchemy import Boolean, ForeignKey, Integer, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.base import Base, TimestampMixin


class ProductCategory(Base, TimestampMixin):
    """Danh mục hàng hóa do người dùng tự quản lý (ví dụ: Nguyên liệu, Bao bì, Nấm sấy lạnh...)."""

    __tablename__ = "product_categories"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(50), unique=True)
    name: Mapped[str] = mapped_column(String(255))
    description: Mapped[str | None] = mapped_column(String(500), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Product(Base, TimestampMixin):
    """Hàng hóa dùng chung: nguyên liệu, bao bì, thành phẩm (FR-ERP-02, phần SKU).
    Giá bán / giá sỉ bậc thang thuộc P1 nên chưa có ở đây."""

    __tablename__ = "products"

    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(50), unique=True)
    gtin: Mapped[str | None] = mapped_column(String(14), unique=True, nullable=True)
    name: Mapped[str] = mapped_column(String(255))
    # chỉ thành phẩm bắt buộc có danh mục; nguyên liệu, bao bì... để trống
    category_id: Mapped[int | None] = mapped_column(
        ForeignKey("product_categories.id", ondelete="RESTRICT"), index=True, nullable=True)
    unit: Mapped[str] = mapped_column(String(30))                    # đơn vị tính: kg, hộp, thùng, bịch...
    spec: Mapped[str | None] = mapped_column(String(100), nullable=True)  # quy cách: 100g, 20 hộp/thùng...
    product_type: Mapped[str] = mapped_column(String(30), default="other", server_default="other")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # giá vốn bình quân gia quyền (VND / đơn vị tính), do module tồn kho tính từ các phiếu nhập
    average_cost: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
    # FR-ERP-12: tồn khả dụng dưới mức này thì cảnh báo; None = không theo dõi
    min_stock: Mapped[Decimal | None] = mapped_column(Numeric(18, 6), nullable=True)


class PackagingBom(Base, TimestampMixin):
    """BOM đóng gói hộp/thùng của một thành phẩm (FR-ERP-02)."""

    __tablename__ = "packaging_boms"

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="RESTRICT"), unique=True)
    base_quantity: Mapped[int] = mapped_column(Integer)   # định mức cho bao nhiêu đơn vị thành phẩm


class PackagingBomItem(Base, TimestampMixin):
    """Một loại bao bì và định lượng trong BOM đóng gói."""

    __tablename__ = "packaging_bom_items"
    __table_args__ = (UniqueConstraint("bom_id", "product_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    bom_id: Mapped[int] = mapped_column(ForeignKey("packaging_boms.id", ondelete="CASCADE"), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="RESTRICT"), index=True)
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 6))
    position: Mapped[int] = mapped_column(Integer)
