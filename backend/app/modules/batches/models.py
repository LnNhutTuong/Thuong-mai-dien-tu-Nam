from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    LargeBinary,
    Numeric,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.base import Base, TimestampMixin

BATCH_STAGES: tuple[tuple[str, str], ...] = (
    ("phoi_tron", "Phối trộn"),
    ("hap_121", "Hấp 121°C"),
    ("uom_soi", "Ươm sợi"),
    ("ra_qua_the", "Ra quả thể"),
    ("thu_hoach", "Thu hoạch"),
    ("say_lanh_dong_goi", "Sấy lạnh & Đóng gói"),
)
BATCH_STAGE_ORDER: tuple[str, ...] = tuple(code for code, _ in BATCH_STAGES)
BATCH_STAGE_LABELS: dict[str, str] = dict(BATCH_STAGES)


# FR-ERP-05: cảnh báo khi tỷ lệ hao hụt của lô VƯỢT ngưỡng này
LOSS_WARNING_PERCENT = 3
SHELF_ROW_COUNT = 7  # nhà nấm chuẩn có 7 dãy kệ treo
CONTAMINANT_LABELS: dict[str, str] = {
    "trichoderma": "Mốc xanh (Trichoderma)",
    "moc_den": "Mốc đen",
}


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


class ProductionBatch(Base, TimestampMixin):
    """Lô sản xuất VCD-YYYY-NNN với BOM snapshot và 6 chặng theo FR-ERP-03..06."""

    __tablename__ = "production_batches"

    id: Mapped[int] = mapped_column(primary_key=True)
    batch_code: Mapped[str] = mapped_column(String(30), unique=True, index=True)
    formula_id: Mapped[int] = mapped_column(
        ForeignKey("substrate_formulas.id", ondelete="RESTRICT"), index=True
    )
    formula_name: Mapped[str] = mapped_column(String(255))
    bag_count: Mapped[int] = mapped_column(Integer)
    rejected_bag_count: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(30), default="phoi_tron", index=True)
    warehouse_id: Mapped[int | None] = mapped_column(
        ForeignKey("warehouses.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    bin_id: Mapped[int | None] = mapped_column(
        ForeignKey("bins.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    assignee_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    start_date: Mapped[date] = mapped_column(Date)
    expected_end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    actual_end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    fresh_yield_kg: Mapped[Decimal | None] = mapped_column(Numeric(12, 3), nullable=True)
    dry_yield_kg: Mapped[Decimal | None] = mapped_column(Numeric(12, 3), nullable=True)
    note: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    created_by_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), index=True
    )


class ProductionBatchItem(Base, TimestampMixin):
    """Định mức nguyên liệu đã quy đổi và chốt cứng (snapshot) tại thời điểm tạo Lô."""

    __tablename__ = "production_batch_items"
    __table_args__ = (
        UniqueConstraint("batch_id", "product_id"),
        UniqueConstraint("batch_id", "position"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    batch_id: Mapped[int] = mapped_column(
        ForeignKey("production_batches.id", ondelete="CASCADE"), index=True
    )
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), index=True
    )
    sku: Mapped[str] = mapped_column(String(50))
    product_name: Mapped[str] = mapped_column(String(255))
    unit: Mapped[str] = mapped_column(String(50))
    base_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 6))
    required_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 6))
    position: Mapped[int] = mapped_column(Integer)


class ProductionBatchStageLog(Base):
    """Lịch sử chuyển chặng tuần tự của Lô sản xuất."""

    __tablename__ = "production_batch_stage_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    batch_id: Mapped[int] = mapped_column(
        ForeignKey("production_batches.id", ondelete="CASCADE"), index=True
    )
    from_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    to_status: Mapped[str] = mapped_column(String(30))
    changed_by_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), index=True
    )
    changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    rejected_bags: Mapped[int] = mapped_column(Integer, default=0)
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)


class ProductionBatchDiscard(Base):
    """Phiếu hủy bịch nhiễm: số lượng, loại mốc, dãy kệ và ảnh chụp (FR-ERP-05)."""

    __tablename__ = "production_batch_discards"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_batch_discard_quantity"),
        CheckConstraint("shelf_row BETWEEN 1 AND 7", name="ck_batch_discard_shelf_row"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    batch_id: Mapped[int] = mapped_column(
        ForeignKey("production_batches.id", ondelete="CASCADE"), index=True
    )
    quantity: Mapped[int] = mapped_column(Integer)
    contaminant: Mapped[str] = mapped_column(String(30))
    shelf_row: Mapped[int] = mapped_column(Integer)
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    photo_key: Mapped[str | None] = mapped_column(String(255), nullable=True)  # tên file trên MinIO
    # Chỉ còn cho phiếu ghi trước khi có MinIO. deferred: danh sách lô không kéo theo dữ liệu ảnh
    photo: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True, nullable=True)
    photo_type: Mapped[str] = mapped_column(String(30))
    photo_sha256: Mapped[str] = mapped_column(String(64))
    created_by_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
