from decimal import Decimal

from sqlalchemy import Boolean, ForeignKey, Numeric, String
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
    category_id: Mapped[int] = mapped_column(ForeignKey("product_categories.id", ondelete="RESTRICT"), index=True)
    unit: Mapped[str] = mapped_column(String(30))                    # đơn vị tính: kg, hộp, thùng, bịch...
    spec: Mapped[str | None] = mapped_column(String(100), nullable=True)  # quy cách: 100g, 20 hộp/thùng...
    product_type: Mapped[str] = mapped_column(String(30), default="other", server_default="other")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # giá vốn bình quân gia quyền (VND / đơn vị tính), do module tồn kho tính từ các phiếu nhập
    average_cost: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
