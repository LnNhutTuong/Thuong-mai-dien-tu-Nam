from decimal import Decimal

from sqlalchemy import ForeignKey, Integer, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.base import Base, TimestampMixin


class SubstrateFormula(Base, TimestampMixin):
    """BOM cơ chất tự do, dùng làm định mức cho Lô sản xuất."""

    __tablename__ = "substrate_formulas"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(255), index=True)
    base_bag_count: Mapped[int] = mapped_column(Integer)


class SubstrateFormulaItem(Base, TimestampMixin):
    """Một dòng hàng hóa và định lượng trong công thức cơ chất."""

    __tablename__ = "substrate_formula_items"
    __table_args__ = (
        UniqueConstraint("formula_id", "product_id"),
        UniqueConstraint("formula_id", "position"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    formula_id: Mapped[int] = mapped_column(
        ForeignKey("substrate_formulas.id", ondelete="CASCADE"), index=True
    )
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), index=True
    )
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 6))
    position: Mapped[int] = mapped_column(Integer)
