import { apiDownload, apiRequest } from "@/shared/http";
import type {
  CleanRate,
  CleanRateDto,
  Dashboard,
  DashboardDto,
  DateRange,
  Harvest,
  HarvestDto,
  Revenue,
  RevenueDto,
  Stock,
  StockDto,
} from "./types";

function toRevenue(dto: RevenueDto): Revenue {
  return {
    total: Number(dto.total),
    b2c: Number(dto.b2c),
    b2b: Number(dto.b2b),
    orderCount: dto.order_count,
    previousTotal: Number(dto.previous_total),
    series: dto.series.map((p) => ({ periodStart: p.period_start, b2c: Number(p.b2c), b2b: Number(p.b2b) })),
    topProducts: dto.top_products.map((p) => ({
      productId: p.product_id,
      sku: p.sku,
      productName: p.product_name,
      unit: p.unit,
      quantity: Number(p.quantity),
      amount: Number(p.amount),
    })),
  };
}

function toStock(dto: StockDto): Stock {
  return {
    lotCount: dto.lot_count,
    nearExpiryCount: dto.near_expiry_count,
    expiredCount: dto.expired_count,
    defectiveCount: dto.defective_count,
    lots: dto.lots.map((x) => ({
      lotId: x.lot_id,
      lotCode: x.lot_code,
      batchCode: x.batch_code,
      sku: x.sku,
      productName: x.product_name,
      unit: x.unit,
      warehouseName: x.warehouse_name,
      quantityOnHand: Number(x.quantity_on_hand),
      reservedQuantity: Number(x.reserved_quantity),
      expiryDate: x.expiry_date,
      status: x.status,
    })),
  };
}

function toHarvest(dto: HarvestDto): Harvest {
  return {
    freshKg: Number(dto.fresh_kg),
    dryKg: Number(dto.dry_kg),
    series: dto.series.map((p) => ({ periodStart: p.period_start, freshKg: Number(p.fresh_kg), dryKg: Number(p.dry_kg) })),
  };
}

function toCleanRate(dto: CleanRateDto): CleanRate {
  return {
    batchCount: dto.batch_count,
    bagCount: dto.bag_count,
    rejectedBagCount: dto.rejected_bag_count,
    cleanPercent: dto.clean_percent === null ? null : Number(dto.clean_percent),
    lossWarningPercent: dto.loss_warning_percent,
    warningCount: dto.warning_count,
    batches: dto.batches.map((b) => ({
      batchId: b.batch_id,
      batchCode: b.batch_code,
      statusLabel: b.status_label,
      bagCount: b.bag_count,
      rejectedBagCount: b.rejected_bag_count,
      cleanPercent: Number(b.clean_percent),
      lossWarning: b.loss_warning,
    })),
    contaminants: dto.contaminants,
  };
}

const query = (range: DateRange) => new URLSearchParams({ date_from: range.from, date_to: range.to }).toString();

export async function getDashboard(range: DateRange): Promise<Dashboard> {
  const dto = await apiRequest<DashboardDto>("GET", `/dashboard?${query(range)}`);
  return {
    dateFrom: dto.date_from,
    dateTo: dto.date_to,
    granularity: dto.granularity,
    revenue: dto.revenue && toRevenue(dto.revenue),
    stock: dto.stock && toStock(dto.stock),
    harvest: dto.harvest && toHarvest(dto.harvest),
    cleanRate: dto.clean_rate && toCleanRate(dto.clean_rate),
    exportSections: dto.export_sections,
  };
}

export function downloadDashboardExcel(range: DateRange): Promise<Blob> {
  return apiDownload(`/dashboard/export?${query(range)}`);
}
