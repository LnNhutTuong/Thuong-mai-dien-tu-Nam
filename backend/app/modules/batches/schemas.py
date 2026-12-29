from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


class FormulaItemIn(BaseModel):
    product_id: int = Field(gt=0)
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=6)


class SubstrateFormulaIn(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    base_bag_count: int = Field(gt=0)
    items: list[FormulaItemIn] = Field(min_length=1)

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Tên công thức không được để trống")
        return value

    @model_validator(mode="after")
    def unique_products(self):
        product_ids = [item.product_id for item in self.items]
        if len(product_ids) != len(set(product_ids)):
            raise ValueError("Mỗi hàng hóa chỉ được xuất hiện một lần trong công thức")
        return self


class FormulaItemOut(BaseModel):
    id: int
    product_id: int
    sku: str
    product_name: str
    unit: str
    quantity: Decimal
    position: int


class SubstrateFormulaOut(BaseModel):
    id: int
    name: str
    base_bag_count: int
    items: list[FormulaItemOut]


class FormulaProductOut(BaseModel):
    id: int
    sku: str
    name: str
    unit: str
    product_type: str


def _strain(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("Nguồn giống gốc không được để trống")
    return value


class BatchCreateIn(BaseModel):
    formula_id: int = Field(gt=0)
    bag_count: int = Field(gt=0)
    strain_source: str = Field(min_length=1, max_length=255)

    _check_strain = field_validator("strain_source")(_strain)
    warehouse_id: int | None = Field(default=None, gt=0)
    bin_id: int | None = Field(default=None, gt=0)
    assignee_id: int | None = Field(default=None, gt=0)
    start_date: date | None = None
    expected_end_date: date | None = None
    note: str | None = Field(default=None, max_length=1000)

    @model_validator(mode="after")
    def validate_dates(self):
        if self.start_date and self.expected_end_date and self.expected_end_date <= self.start_date:
            raise ValueError("Ngày dự kiến hoàn thành phải sau ngày bắt đầu")
        return self


class BatchUpdateIn(BaseModel):
    # không gửi hoặc null -> giữ nguyên
    strain_source: str | None = Field(default=None, max_length=255)
    warehouse_id: int | None = Field(default=None, gt=0)
    bin_id: int | None = Field(default=None, gt=0)
    assignee_id: int | None = Field(default=None, gt=0)
    expected_end_date: date | None = None
    actual_end_date: date | None = None
    fresh_yield_kg: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=3)
    dry_yield_kg: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=3)
    note: str | None = Field(default=None, max_length=1000)


class BatchAdvanceIn(BaseModel):
    to_status: str = Field(min_length=1, max_length=30)
    rejected_bags: int = Field(default=0, ge=0)
    fresh_yield_kg: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=3)
    dry_yield_kg: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=3)
    actual_end_date: date | None = None
    note: str | None = Field(default=None, max_length=500)


class BatchItemOut(BaseModel):
    id: int
    product_id: int
    sku: str
    product_name: str
    unit: str
    base_quantity: Decimal
    required_quantity: Decimal
    position: int


class BatchStageLogOut(BaseModel):
    id: int
    from_status: str | None
    to_status: str
    changed_by_id: int
    changed_by_name: str
    changed_at: datetime
    rejected_bags: int
    note: str | None


class BatchDiscardIn(BaseModel):
    quantity: int = Field(gt=0)
    contaminant: Literal["trichoderma", "moc_den"]
    shelf_row: int = Field(ge=1, le=7)
    note: str | None = Field(default=None, max_length=500)
    # ảnh mã hóa base64, tối đa khoảng 3 MB sau khi giải mã
    photo_base64: str = Field(min_length=1, max_length=4_200_000)


class BatchDiscardOut(BaseModel):
    id: int
    quantity: int
    contaminant: str
    contaminant_label: str
    shelf_row: int
    note: str | None
    created_by_name: str
    created_at: datetime


class BatchDiscardPhotoOut(BaseModel):
    content_type: str
    photo_base64: str


class BatchHarvestIn(BaseModel):
    harvest_date: date | None = None  # để trống -> hôm nay
    fresh_kg: Decimal = Field(gt=0, max_digits=12, decimal_places=3)
    note: str | None = Field(default=None, max_length=500)


class BatchHarvestOut(BaseModel):
    id: int
    harvest_date: date
    fresh_kg: Decimal
    note: str | None
    drying_run_id: int | None
    created_by_name: str


class BatchDryingRunIn(BaseModel):
    harvest_ids: list[int] = Field(min_length=1, max_length=200)
    started_date: date
    duration_hours: Decimal = Field(gt=0, le=240, max_digits=4, decimal_places=1)
    temperature_c: Decimal = Field(ge=0, le=100, max_digits=4, decimal_places=1)
    final_moisture_percent: Decimal = Field(ge=0, lt=100, max_digits=3, decimal_places=1)
    dry_kg: Decimal = Field(gt=0, max_digits=12, decimal_places=3)
    note: str | None = Field(default=None, max_length=500)


class BatchDryingRunOut(BaseModel):
    id: int
    started_date: date
    duration_hours: Decimal
    temperature_c: Decimal
    final_moisture_percent: Decimal
    fresh_kg: Decimal
    dry_kg: Decimal
    fresh_to_dry_ratio: Decimal
    temperature_ok: bool
    moisture_ok: bool
    note: str | None
    created_by_name: str


class ProductionBatchOut(BaseModel):
    id: int
    batch_code: str
    formula_id: int
    formula_name: str
    strain_source: str | None
    bag_count: int
    rejected_bag_count: int
    active_bag_count: int
    loss_rate_percent: Decimal
    loss_warning: bool
    status: str
    status_label: str
    warehouse_id: int | None
    warehouse_name: str | None
    bin_id: int | None
    bin_code: str | None
    assignee_id: int | None
    assignee_name: str | None
    start_date: date
    expected_end_date: date | None
    actual_end_date: date | None
    fresh_yield_kg: Decimal | None
    dry_yield_kg: Decimal | None
    note: str | None
    materials_issued: bool = False
    created_by_id: int
    created_at: datetime
    updated_at: datetime
    items: list[BatchItemOut]
    stage_logs: list[BatchStageLogOut]
    discards: list[BatchDiscardOut]
    harvests: list[BatchHarvestOut]
    drying_runs: list[BatchDryingRunOut]


class BatchWarehouseOption(BaseModel):
    id: int
    code: str
    name: str


class BatchBinOption(BaseModel):
    id: int
    warehouse_id: int
    code: str


class BatchAssigneeOption(BaseModel):
    id: int
    full_name: str
    email: str


class BatchFormOptionsOut(BaseModel):
    warehouses: list[BatchWarehouseOption]
    bins: list[BatchBinOption]
    assignees: list[BatchAssigneeOption]
