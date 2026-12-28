from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Date, DateTime, ForeignKey, Index, Numeric, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.base import Base, TimestampMixin


class InventoryLot(Base, TimestampMixin):
    """Lô tồn kho theo hàng hóa, kho, kệ và HSD (FR-ERP-08, 09)."""

    __tablename__ = "inventory_lots"

    id: Mapped[int] = mapped_column(primary_key=True)
    lot_code: Mapped[str] = mapped_column(String(60), unique=True, index=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), index=True
    )
    warehouse_id: Mapped[int] = mapped_column(
        ForeignKey("warehouses.id", ondelete="RESTRICT"), index=True
    )
    bin_id: Mapped[int | None] = mapped_column(
        ForeignKey("bins.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    production_batch_id: Mapped[int | None] = mapped_column(
        ForeignKey("production_batches.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    initial_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 6))
    quantity_on_hand: Mapped[Decimal] = mapped_column(Numeric(18, 6))
    reserved_quantity: Mapped[Decimal] = mapped_column(
        Numeric(18, 6), default=Decimal("0"), server_default="0"
    )
    received_date: Mapped[date] = mapped_column(Date, index=True)
    mfg_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    supplier_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    # FR-ERP-08: chứng từ và đơn giá (VND / đơn vị tính) của phiếu nhập mua từ NCC
    document_no: Mapped[str | None] = mapped_column(String(100), nullable=True)
    unit_cost: Mapped[Decimal | None] = mapped_column(Numeric(18, 2), nullable=True)
    created_by_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), index=True
    )
    # FR-ERP-09: lần gần nhất Dự án 3 nhận đủ thông tin lô và mã thùng; None = chưa gửi hoặc đã đổi
    trace_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class LotCarton(Base):
    """Một thùng của lô thành phẩm, mang mã SSCC 18 số (FR-ERP-09)."""

    __tablename__ = "lot_cartons"
    __table_args__ = (UniqueConstraint("lot_id", "seq", name="uq_lot_cartons_lot_seq"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    lot_id: Mapped[int] = mapped_column(
        ForeignKey("inventory_lots.id", ondelete="RESTRICT"), index=True
    )
    # chỉ trống trong lúc đang tạo: mã được tính từ id của dòng nên phải ghi dòng trước
    sscc: Mapped[str | None] = mapped_column(String(18), unique=True, nullable=True)
    seq: Mapped[int] = mapped_column()
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 6))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class StockMovement(Base):
    """Sổ cái biến động nhập / xuất / điều chỉnh theo lô kho (FR-ERP-08..10)."""

    __tablename__ = "stock_movements"
    __table_args__ = (
        Index("ix_stock_movements_reference", "reference_type", "reference_id", "movement_type"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    lot_id: Mapped[int] = mapped_column(
        ForeignKey("inventory_lots.id", ondelete="RESTRICT"), index=True
    )
    movement_type: Mapped[str] = mapped_column(String(20), index=True)
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 6))
    balance_after: Mapped[Decimal] = mapped_column(Numeric(18, 6))
    reference_type: Mapped[str | None] = mapped_column(String(50), nullable=True)
    reference_id: Mapped[str | None] = mapped_column(String(50), nullable=True)
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
