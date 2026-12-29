export type Granularity = "day" | "week" | "month";
export type DashboardSection = "revenue" | "stock" | "batches";
export type LotStatus = "ok" | "near_expiry" | "expired" | "defective";

export interface DateRange {
  from: string;
  to: string;
}

export interface RevenueDto {
  total: string | number;
  b2c: string | number;
  b2b: string | number;
  order_count: number;
  previous_total: string | number;
  series: { period_start: string; b2c: string | number; b2b: string | number }[];
  top_products: {
    product_id: number;
    sku: string;
    product_name: string;
    unit: string;
    quantity: string | number;
    amount: string | number;
  }[];
}

export interface StockDto {
  lot_count: number;
  near_expiry_count: number;
  expired_count: number;
  defective_count: number;
  lots: {
    lot_id: number;
    lot_code: string;
    batch_code: string | null;
    sku: string;
    product_name: string;
    unit: string;
    warehouse_name: string;
    quantity_on_hand: string | number;
    reserved_quantity: string | number;
    expiry_date: string | null;
    status: LotStatus;
  }[];
}

export interface HarvestDto {
  fresh_kg: string | number;
  dry_kg: string | number;
  series: { period_start: string; fresh_kg: string | number; dry_kg: string | number }[];
}

export interface CleanRateDto {
  batch_count: number;
  bag_count: number;
  rejected_bag_count: number;
  clean_percent: string | number | null;
  loss_warning_percent: number;
  warning_count: number;
  batches: {
    batch_id: number;
    batch_code: string;
    status_label: string;
    bag_count: number;
    rejected_bag_count: number;
    clean_percent: string | number;
    loss_warning: boolean;
  }[];
  contaminants: { code: string; label: string; quantity: number }[];
}

export interface DashboardDto {
  date_from: string;
  date_to: string;
  granularity: Granularity;
  revenue: RevenueDto | null;
  stock: StockDto | null;
  harvest: HarvestDto | null;
  clean_rate: CleanRateDto | null;
  export_sections: DashboardSection[];
}

export interface Revenue {
  total: number;
  b2c: number;
  b2b: number;
  orderCount: number;
  previousTotal: number;
  series: { periodStart: string; b2c: number; b2b: number }[];
  topProducts: { productId: number; sku: string; productName: string; unit: string; quantity: number; amount: number }[];
}

export interface StockLot {
  lotId: number;
  lotCode: string;
  batchCode: string | null;
  sku: string;
  productName: string;
  unit: string;
  warehouseName: string;
  quantityOnHand: number;
  reservedQuantity: number;
  expiryDate: string | null;
  status: LotStatus;
}

export interface Stock {
  lotCount: number;
  nearExpiryCount: number;
  expiredCount: number;
  defectiveCount: number;
  lots: StockLot[];
}

export interface Harvest {
  freshKg: number;
  dryKg: number;
  series: { periodStart: string; freshKg: number; dryKg: number }[];
}

export interface CleanRate {
  batchCount: number;
  bagCount: number;
  rejectedBagCount: number;
  cleanPercent: number | null;
  lossWarningPercent: number;
  warningCount: number;
  batches: {
    batchId: number;
    batchCode: string;
    statusLabel: string;
    bagCount: number;
    rejectedBagCount: number;
    cleanPercent: number;
    lossWarning: boolean;
  }[];
  contaminants: { code: string; label: string; quantity: number }[];
}

export interface Dashboard {
  dateFrom: string;
  dateTo: string;
  granularity: Granularity;
  revenue: Revenue | null;
  stock: Stock | null;
  harvest: Harvest | null;
  cleanRate: CleanRate | null;
  exportSections: DashboardSection[];
}
