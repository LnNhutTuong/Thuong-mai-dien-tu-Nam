"""FR-ERP-21: số liệu cho trang Tổng quan. Chỉ đọc, không sửa dữ liệu nghiệp vụ.

Doanh thu = tiền hàng (tổng đơn trừ phí vận chuyển) của đơn đã xuất kho, tính theo ngày xuất.
Đơn đã hủy hoặc hoàn mang trạng thái cancelled nên không được tính. Đơn hãng vận chuyển báo đang hoàn
(shipping_status "returned") cũng không tính, dù kho chưa ghi nhận hàng về.
Mọi ngày đều theo giờ Việt Nam.
"""
from collections.abc import Callable
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal

from sqlalchemy import and_, case, exists, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import VN, today_vn
from app.core.errors import UnprocessableError
from app.modules.batches.models import (
    BATCH_STAGE_LABELS,
    CONTAMINANT_LABELS,
    LOSS_WARNING_PERCENT,
    ProductionBatch,
    ProductionBatchDiscard,
    ProductionBatchDryingRun,
    ProductionBatchHarvest,
)
from app.modules.dashboard.schemas import (
    BatchCleanOut,
    CleanRateOut,
    ContaminantOut,
    DashboardOut,
    HarvestOut,
    HarvestPointOut,
    RevenueOut,
    RevenuePointOut,
    StockLotOut,
    StockOut,
    TopProductOut,
)
from app.modules.inventory.models import InventoryLot
from app.modules.inventory.service import NEAR_EXPIRY_DAYS
from app.modules.orders.models import Order, OrderItem
from app.modules.products.models import Product
from app.modules.warehouses.models import Warehouse

REVENUE_STATUSES = ("shipping", "completed")
DEFAULT_RANGE_DAYS = 30
MAX_RANGE_DAYS = 731
LOT_LIMIT = 10
BATCH_LIMIT = 10
TOP_PRODUCT_LIMIT = 5
ZERO = Decimal("0")


def resolve_range(date_from: date | None, date_to: date | None) -> tuple[date, date]:
    if any(d is not None and not 2000 <= d.year <= 2100 for d in (date_from, date_to)):
        raise UnprocessableError("Ngày không hợp lệ")
    end = date_to or today_vn()
    start = date_from or end - timedelta(days=DEFAULT_RANGE_DAYS - 1)
    if start > end:
        raise UnprocessableError("Ngày bắt đầu phải trước hoặc bằng ngày kết thúc")
    if (end - start).days >= MAX_RANGE_DAYS:
        raise UnprocessableError("Chỉ xem được tối đa 2 năm một lần")
    return start, end


def granularity_of(start: date, end: date) -> str:
    days = (end - start).days + 1
    if days <= 31:
        return "day"
    return "week" if days <= 182 else "month"


def period_of(day: date, start: date, granularity: str) -> date:
    """Ngày đầu của cột chứa `day`; cột đầu tiên bắt đầu từ `start`."""
    if granularity == "week":
        day = day - timedelta(days=day.weekday())
    elif granularity == "month":
        day = day.replace(day=1)
    return max(day, start)


def periods(start: date, end: date, granularity: str) -> list[date]:
    found: dict[date, None] = {}
    day = start
    while day <= end:
        found[period_of(day, start, granularity)] = None
        day += timedelta(days=1)
    return list(found)


def _bounds(start: date, end: date) -> tuple[datetime, datetime]:
    """Khoảng [0h ngày start, 0h sau ngày end) giờ Việt Nam, đổi ra UTC."""
    low = datetime.combine(start, time.min, VN).astimezone(UTC)
    high = datetime.combine(end + timedelta(days=1), time.min, VN).astimezone(UTC)
    return low, high


def _vn_date(moment: datetime) -> date:
    if moment.tzinfo is None:   # SQLite (test) trả giờ UTC không kèm múi giờ
        moment = moment.replace(tzinfo=UTC)
    return moment.astimezone(VN).date()


def _sold_between(start: date, end: date) -> tuple:
    low, high = _bounds(start, end)
    return (
        Order.status.in_(REVENUE_STATUSES),
        Order.shipped_at >= low,
        Order.shipped_at < high,
        or_(Order.shipping_status.is_(None), Order.shipping_status != "returned"),
    )


def _goods_amount(total: Decimal, shipping_fee: Decimal) -> Decimal:
    return max(ZERO, Decimal(total) - Decimal(shipping_fee))


async def revenue(db: AsyncSession, start: date, end: date) -> RevenueOut:
    granularity = granularity_of(start, end)
    buckets = {p: {"b2c": ZERO, "b2b": ZERO} for p in periods(start, end, granularity)}
    columns = (Order.order_type, Order.shipped_at, Order.total_amount, Order.shipping_fee)
    count = 0
    for order_type, shipped_at, total, fee in await db.execute(select(*columns).where(*_sold_between(start, end))):
        channel = "b2b" if order_type == "b2b" else "b2c"
        buckets[period_of(_vn_date(shipped_at), start, granularity)][channel] += _goods_amount(total, fee)
        count += 1

    length = (end - start).days + 1
    previous = await db.execute(
        select(Order.total_amount, Order.shipping_fee).where(
            *_sold_between(start - timedelta(days=length), start - timedelta(days=1))
        )
    )
    b2c = sum((v["b2c"] for v in buckets.values()), ZERO)
    b2b = sum((v["b2b"] for v in buckets.values()), ZERO)
    return RevenueOut(
        total=b2c + b2b,
        b2c=b2c,
        b2b=b2b,
        order_count=count,
        previous_total=sum((_goods_amount(total, fee) for total, fee in previous), ZERO),
        series=[RevenuePointOut(period_start=p, **v) for p, v in buckets.items()],
        top_products=await top_products(db, start, end, TOP_PRODUCT_LIMIT),
    )


async def top_products(db: AsyncSession, start: date, end: date, limit: int | None) -> list[TopProductOut]:
    """Bán chạy theo tiền hàng (trước giảm giá của cả đơn). Số lượng khác đơn vị nên không dùng để xếp hạng."""
    quantity = func.sum(OrderItem.quantity)
    amount = func.sum(OrderItem.line_total)
    stmt = (
        select(Product.id, Product.sku, Product.name, Product.unit, quantity, amount)
        .join(OrderItem, OrderItem.product_id == Product.id)
        .join(Order, Order.id == OrderItem.order_id)
        .where(*_sold_between(start, end))
        .group_by(Product.id, Product.sku, Product.name, Product.unit)
        .order_by(amount.desc(), Product.sku)
    )
    if limit is not None:
        stmt = stmt.limit(limit)
    return [
        TopProductOut(product_id=pid, sku=sku, product_name=name, unit=unit,
                      quantity=Decimal(str(qty)), amount=Decimal(str(total)))
        for pid, sku, name, unit, qty, total in await db.execute(stmt)
    ]


# Thứ tự hiện: cần chú ý trước
_STATUSES = ("expired", "near_expiry", "ok", "defective")


async def stock(db: AsyncSession, limit: int | None = LOT_LIMIT) -> StockOut:
    """Tồn hiện tại theo lô, không phụ thuộc khoảng ngày. Đếm và cắt bằng SQL, không nạp cả kho."""
    today = today_vn()
    soon = today + timedelta(days=NEAR_EXPIRY_DAYS)
    rank = case(
        (Warehouse.kind == "defective", _STATUSES.index("defective")),
        (InventoryLot.expiry_date <= today, _STATUSES.index("expired")),
        (and_(Product.product_type == "finished_good", InventoryLot.expiry_date < soon), _STATUSES.index("near_expiry")),
        else_=_STATUSES.index("ok"),
    )

    def in_stock(*columns):
        return (
            select(*columns)
            .select_from(InventoryLot)
            .join(Product, Product.id == InventoryLot.product_id)
            .join(Warehouse, Warehouse.id == InventoryLot.warehouse_id)
            .where(InventoryLot.quantity_on_hand > 0)
        )

    # Gom theo cột của truy vấn con: PostgreSQL không nhận GROUP BY lặp lại biểu thức CASE có tham số
    ranked = in_stock(rank.label("status_rank")).subquery()
    counts = dict((await db.execute(
        select(ranked.c.status_rank, func.count()).group_by(ranked.c.status_rank)
    )).all())
    count_of = {name: counts.get(i, 0) for i, name in enumerate(_STATUSES)}

    stmt = (
        in_stock(InventoryLot, Product, Warehouse, ProductionBatch.batch_code, rank)
        .outerjoin(ProductionBatch, ProductionBatch.id == InventoryLot.production_batch_id)
        .order_by(rank, InventoryLot.expiry_date.asc().nulls_last(), InventoryLot.lot_code)
    )
    if limit is not None:
        stmt = stmt.limit(limit)
    lots = [
        StockLotOut(
            lot_id=lot.id, lot_code=lot.lot_code, batch_code=batch_code, sku=product.sku,
            product_name=product.name, unit=product.unit, warehouse_name=warehouse.name,
            quantity_on_hand=lot.quantity_on_hand, reserved_quantity=lot.reserved_quantity,
            expiry_date=lot.expiry_date, status=_STATUSES[status_rank],
        )
        for lot, product, warehouse, batch_code, status_rank in await db.execute(stmt)
    ]
    return StockOut(
        lot_count=sum(count_of.values()),
        near_expiry_count=count_of["near_expiry"],
        expired_count=count_of["expired"],
        defective_count=count_of["defective"],
        lots=lots,
    )


async def harvest(db: AsyncSession, start: date, end: date) -> HarvestOut:
    granularity = granularity_of(start, end)
    buckets = {p: {"fresh_kg": ZERO, "dry_kg": ZERO} for p in periods(start, end, granularity)}

    def add(key: str) -> Callable[[date, Decimal], None]:
        def put(day: date, kg: Decimal) -> None:
            buckets[period_of(day, start, granularity)][key] += Decimal(kg)
        return put

    # Lô có phiếu thì lấy theo phiếu. Lô cũ chỉ nhập tổng sản lượng tay thì tính vào ngày kết thúc lô
    sources = (
        ("fresh_kg", ProductionBatchHarvest, ProductionBatchHarvest.harvest_date,
         ProductionBatchHarvest.fresh_kg, ProductionBatch.fresh_yield_kg),
        ("dry_kg", ProductionBatchDryingRun, ProductionBatchDryingRun.started_date,
         ProductionBatchDryingRun.dry_kg, ProductionBatch.dry_yield_kg),
    )
    for key, record, record_date, record_kg, batch_kg in sources:
        put = add(key)
        for day, kg in await db.execute(select(record_date, record_kg).where(record_date.between(start, end))):
            put(day, kg)
        manual = select(ProductionBatch.actual_end_date, batch_kg).where(
            ProductionBatch.actual_end_date.between(start, end),
            batch_kg.is_not(None),
            ~exists().where(record.batch_id == ProductionBatch.id),
        )
        for day, kg in await db.execute(manual):
            put(day, kg)

    return HarvestOut(
        fresh_kg=sum((v["fresh_kg"] for v in buckets.values()), ZERO),
        dry_kg=sum((v["dry_kg"] for v in buckets.values()), ZERO),
        series=[HarvestPointOut(period_start=p, **v) for p, v in buckets.items()],
    )


def _percent(clean: int, total: int) -> Decimal:
    return (Decimal(clean) * 100 / Decimal(total)).quantize(Decimal("0.1"))


async def clean_rate(db: AsyncSession, start: date, end: date, limit: int | None = BATCH_LIMIT) -> CleanRateOut:
    """Tính trên các lô có thời gian nuôi trồng giao với khoảng ngày đang xem."""
    batches = (await db.scalars(
        select(ProductionBatch).where(
            ProductionBatch.start_date <= end,
            (ProductionBatch.actual_end_date.is_(None)) | (ProductionBatch.actual_end_date >= start),
        )
    )).all()
    rows = [
        BatchCleanOut(
            batch_id=b.id,
            batch_code=b.batch_code,
            status_label=BATCH_STAGE_LABELS.get(b.status, b.status),
            bag_count=b.bag_count,
            rejected_bag_count=b.rejected_bag_count,
            clean_percent=_percent(max(0, b.bag_count - b.rejected_bag_count), b.bag_count),
            loss_warning=b.rejected_bag_count * 100 > b.bag_count * LOSS_WARNING_PERCENT,
        )
        for b in batches
    ]
    rows.sort(key=lambda r: (r.clean_percent, r.batch_code))
    bags = sum(r.bag_count for r in rows)
    rejected = sum(r.rejected_bag_count for r in rows)

    low, high = _bounds(start, end)
    contaminants = await db.execute(
        select(ProductionBatchDiscard.contaminant, func.sum(ProductionBatchDiscard.quantity))
        .where(ProductionBatchDiscard.created_at >= low, ProductionBatchDiscard.created_at < high)
        .group_by(ProductionBatchDiscard.contaminant)
        .order_by(func.sum(ProductionBatchDiscard.quantity).desc())
    )
    return CleanRateOut(
        batch_count=len(rows),
        bag_count=bags,
        rejected_bag_count=rejected,
        clean_percent=_percent(max(0, bags - rejected), bags) if bags else None,
        loss_warning_percent=LOSS_WARNING_PERCENT,
        warning_count=sum(1 for r in rows if r.loss_warning),
        batches=rows if limit is None else rows[:limit],
        contaminants=[
            ContaminantOut(code=code, label=CONTAMINANT_LABELS.get(code, code), quantity=int(qty))
            for code, qty in contaminants
        ],
    )


async def overview(
    db: AsyncSession, date_from: date | None, date_to: date | None, *,
    see_revenue: bool, see_stock: bool, see_batches: bool, export_sections: list[str],
) -> DashboardOut:
    start, end = resolve_range(date_from, date_to)
    return DashboardOut(
        date_from=start,
        date_to=end,
        granularity=granularity_of(start, end),
        revenue=await revenue(db, start, end) if see_revenue else None,
        stock=await stock(db) if see_stock else None,
        harvest=await harvest(db, start, end) if see_batches else None,
        clean_rate=await clean_rate(db, start, end) if see_batches else None,
        export_sections=export_sections,
    )
