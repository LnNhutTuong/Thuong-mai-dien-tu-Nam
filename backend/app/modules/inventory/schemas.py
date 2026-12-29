from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, Field, model_validator


class ReceiveLotIn(BaseModel):
    product_id: int = Field(gt=0)
    warehouse_id: int = Field(gt=0)
    bin_id: int | None = Field(default=None, gt=0)
    production_batch_id: int | None = Field(default=None, gt=0)
    lot_code: str | None = Field(default=None, max_length=60)
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=6)
    received_date: date | None = None
    mfg_date: date | None = None
    expiry_date: date | None = None
    supplier_name: str | None = Field(default=None, max_length=255)
    note: str | None = Field(default=None, max_length=500)
    document_no: str | None = Field(default=None, max_length=100)
    unit_cost: Decimal | None = Field(default=None, gt=0, max_digits=14, decimal_places=2)

    @model_validator(mode="after")
    def validate_dates(self):
        if self.mfg_date and self.expiry_date and self.expiry_date <= self.mfg_date:
            raise ValueError("Hạn sử dụng phải sau ngày sản xuất")
        return self


class UpdateLotIn(BaseModel):
    warehouse_id: int = Field(gt=0)
    bin_id: int | None = Field(default=None, gt=0)
    quantity: Decimal | None = Field(default=None, gt=0, max_digits=18, decimal_places=6)
    mfg_date: date | None = None
    expiry_date: date | None = None
    supplier_name: str | None = Field(default=None, max_length=255)
    note: str | None = Field(default=None, max_length=500)
    document_no: str | None = Field(default=None, max_length=100)
    unit_cost: Decimal | None = Field(default=None, gt=0, max_digits=14, decimal_places=2)

    @model_validator(mode="after")
    def validate_dates(self):
        if self.mfg_date and self.expiry_date and self.expiry_date <= self.mfg_date:
            raise ValueError("Hạn sử dụng phải sau ngày sản xuất")
        return self


class LowStockOut(BaseModel):
    product_id: int
    sku: str
    product_name: str
    product_type: str
    unit: str
    available_quantity: Decimal
    min_stock: Decimal


class NearExpiryOut(BaseModel):
    lot_id: int
    lot_code: str
    sku: str
    product_name: str
    unit: str
    warehouse_name: str
    bin_code: str | None
    quantity_on_hand: Decimal
    reserved_quantity: Decimal
    expiry_date: date
    days_left: int


class StockAlertsOut(BaseModel):
    near_expiry_days: int
    low_stock: list[LowStockOut]
    near_expiry: list[NearExpiryOut]


class InventoryLotOut(BaseModel):
    id: int
    lot_code: str
    product_id: int
    sku: str
    product_name: str
    product_type: str
    unit: str
    warehouse_id: int
    warehouse_code: str
    warehouse_name: str
    warehouse_kind: str
    bin_id: int | None
    bin_code: str | None
    production_batch_id: int | None
    production_batch_code: str | None
    initial_quantity: Decimal
    quantity_on_hand: Decimal
    reserved_quantity: Decimal
    available_quantity: Decimal
    received_date: date
    mfg_date: date | None
    expiry_date: date | None
    supplier_name: str | None
    note: str | None
    document_no: str | None
    unit_cost: Decimal | None
    average_cost: Decimal | None
    packaging_issued: bool = False
    created_by_id: int
    created_at: datetime


class StockMovementOut(BaseModel):
    id: int
    lot_id: int
    lot_code: str
    product_id: int
    sku: str
    product_name: str
    unit: str
    warehouse_name: str
    movement_type: str
    quantity: Decimal
    balance_after: Decimal
    reference_type: str | None
    reference_id: str | None
    note: str | None
    created_by_id: int | None
    created_by_name: str
    created_at: datetime


class InventoryProductOption(BaseModel):
    id: int
    sku: str
    name: str
    unit: str
    product_type: str


class InventoryWarehouseOption(BaseModel):
    id: int
    code: str
    name: str
    kind: str


class InventoryBinOption(BaseModel):
    id: int
    warehouse_id: int
    code: str


class InventoryBatchOption(BaseModel):
    id: int
    batch_code: str
    formula_name: str
    actual_end_date: date | None


class InventoryFormOptionsOut(BaseModel):
    products: list[InventoryProductOption]
    warehouses: list[InventoryWarehouseOption]
    bins: list[InventoryBinOption]
    batches: list[InventoryBatchOption]


class IssueFefoIn(BaseModel):
    product_id: int = Field(gt=0)
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=6)
    warehouse_id: int | None = Field(default=None, gt=0)
    reference_type: str | None = Field(default=None, max_length=50)
    reference_id: str | None = Field(default=None, max_length=50)
    note: str | None = Field(default=None, max_length=500)


class IssueBatchBomIn(BaseModel):
    warehouse_id: int | None = Field(default=None, gt=0)
    note: str | None = Field(default=None, max_length=500)


class LotReservationActionIn(BaseModel):
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=6)
    reference_type: str | None = Field(default=None, max_length=50)
    reference_id: str | None = Field(default=None, max_length=50)
    note: str | None = Field(default=None, max_length=500)


class FefoAllocationOut(BaseModel):
    lot_id: int
    lot_code: str
    warehouse_name: str
    bin_code: str | None
    quantity: Decimal
    expiry_date: date | None
    balance_after: Decimal


class FefoOperationOut(BaseModel):
    total_quantity: Decimal
    allocations: list[FefoAllocationOut]


class PackagingLineOut(BaseModel):
    sku: str
    product_name: str
    unit: str
    quantity: Decimal
    available: Decimal | None = None    # None khi đã xuất, dòng là số lượng thực tế đã trừ


class LotPackagingOut(BaseModel):
    issued: bool
    has_bom: bool
    items: list[PackagingLineOut]


class LotCartonsCreateIn(BaseModel):
    units_per_carton: Decimal = Field(gt=0, max_digits=12, decimal_places=3)


class LotCartonOut(BaseModel):
    sscc: str
    seq: int
    quantity: Decimal


class LotCartonsOut(BaseModel):
    lot_code: str
    batch_code: str | None
    unit: str
    initial_quantity: Decimal
    cartons: list[LotCartonOut]
    test_codes: bool          # mã sinh khi chưa có mã doanh nghiệp GS1
    editable: bool            # còn tạo lại / xóa được (hàng chưa rời kho)
    sync_configured: bool
    synced_at: datetime | None
    sync_error: str | None = None

