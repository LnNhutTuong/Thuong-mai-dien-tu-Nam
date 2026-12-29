from datetime import date
from decimal import Decimal

from pydantic import BaseModel


class RevenuePointOut(BaseModel):
    period_start: date
    b2c: Decimal
    b2b: Decimal


class TopProductOut(BaseModel):
    product_id: int
    sku: str
    product_name: str
    unit: str
    quantity: Decimal
    amount: Decimal


class RevenueOut(BaseModel):
    total: Decimal
    b2c: Decimal
    b2b: Decimal
    order_count: int
    previous_total: Decimal          # cùng số ngày, liền trước khoảng đang xem
    series: list[RevenuePointOut]
    top_products: list[TopProductOut]


class StockLotOut(BaseModel):
    lot_id: int
    lot_code: str
    batch_code: str | None
    sku: str
    product_name: str
    unit: str
    warehouse_name: str
    quantity_on_hand: Decimal
    reserved_quantity: Decimal
    expiry_date: date | None
    status: str                      # ok | near_expiry | expired | defective


class StockOut(BaseModel):
    lot_count: int
    near_expiry_count: int
    expired_count: int
    defective_count: int
    lots: list[StockLotOut]          # các lô cần chú ý trước: hết hạn, cận date, rồi theo hạn gần nhất


class HarvestPointOut(BaseModel):
    period_start: date
    fresh_kg: Decimal
    dry_kg: Decimal


class HarvestOut(BaseModel):
    fresh_kg: Decimal
    dry_kg: Decimal
    series: list[HarvestPointOut]


class BatchCleanOut(BaseModel):
    batch_id: int
    batch_code: str
    status_label: str
    bag_count: int
    rejected_bag_count: int
    clean_percent: Decimal
    loss_warning: bool


class ContaminantOut(BaseModel):
    code: str
    label: str
    quantity: int


class CleanRateOut(BaseModel):
    batch_count: int
    bag_count: int
    rejected_bag_count: int
    clean_percent: Decimal | None    # None khi trong kỳ không có lô nào
    loss_warning_percent: int
    warning_count: int               # số lô hao hụt vượt ngưỡng
    batches: list[BatchCleanOut]     # tỷ lệ sạch thấp nhất trước
    contaminants: list[ContaminantOut]   # bịch hủy ghi trong kỳ, theo loại mốc


class DashboardOut(BaseModel):
    """Phần nào người dùng không có quyền xem thì là None."""

    date_from: date
    date_to: date
    granularity: str                 # day | week | month
    revenue: RevenueOut | None
    stock: StockOut | None
    harvest: HarvestOut | None
    clean_rate: CleanRateOut | None
    export_sections: list[str]       # phần được xuất file: revenue, stock, batches
