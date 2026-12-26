// --- DTO (khớp JSON Public API: /api/v1/ecom/categories, /api/v1/ecom/products) ---
export interface StoreCategoryDto {
  id: number;
  code: string;
  name: string;
  description: string | null;
  product_count: number;
}

export interface StoreB2bTierDto {
  min_qty: number;
  tier_1: string;
  tier_2: string | null;
  tier_3: string | null;
}

export interface StoreVariantDto {
  id: number;
  ecom_product_id: number;
  product_id: number;
  sku: string;
  gtin: string | null;
  unit: string;
  pack_label: string;
  weight_grams: number;
  retail_price: string;
  compare_at_price: string | null;
  b2b_tiers: StoreB2bTierDto[];
  is_active: boolean;
}

export interface StoreComboItemDto {
  id: number;
  combo_product_id: number;
  component_variant_id: number;
  component_sku: string;
  component_name: string;
  pack_label: string;
  quantity: number;
}

export interface StoreProductDto {
  id: number;
  category_id: number;
  category_code: string;
  category_name: string;
  name: string;
  slug: string;
  short_desc: string | null;
  description: string | null;
  uses: string | null;
  usage_guide: string | null;
  certifications: string[];
  images: string[];
  is_combo: boolean;
  default_batch_code: string | null;
  seo_title: string | null;
  seo_desc: string | null;
  sort_order: number;
  is_published: boolean;
  variants: StoreVariantDto[];
  combo_items: StoreComboItemDto[];
  traceability?: StoreTraceabilityDto | null;
}

export interface StoreTraceabilityDto {
  batch_code: string;
  source: "fefo" | "default";
  lot_code: string | null;
  expiry_date: string | null;
  available_quantity: string | number | null;
  trace_url: string;
}

export interface TickerMetricDto {
  label: string;
  unit: string;
  value: number | null;
  ts: string | null;
}

export interface LiveTickerDto {
  status: "live" | "cached" | "stale" | "unavailable";
  updated_at: string | null;
  message: string | null;
  temperature: TickerMetricDto;
  humidity: TickerMetricDto;
  co2: TickerMetricDto;
  hepa_pressure: TickerMetricDto;
  ai_clean_mold: TickerMetricDto;
}

export interface SeriesPointDto {
  ts: string;
  value: number;
}

export interface MetricSeriesDto {
  key: string;
  label: string;
  unit: string;
  min: number | null;
  max: number | null;
  avg: number | null;
  points: SeriesPointDto[];
}

export interface StageSummaryDto {
  stage: string;
  label: string;
  status: "completed" | "in_progress" | "not_started" | "unavailable";
  final: boolean;
  window_start: string | null;
  window_end: string | null;
  target_celsius: number | null;
  minutes_at_target: number | null;
  series: MetricSeriesDto[];
  sha256: string | null;
  verified: boolean | null;
  source: "snapshot" | "thingsboard" | null;
  message: string | null;
}

export interface BatchIotSummaryDto {
  batch_code: string;
  generated_at: string;
  complete: boolean;
  sha256: string | null;
  trace_url: string;
  stages: StageSummaryDto[];
}

// --- Type dùng trong UI (camelCase) ---
export interface StoreCategory {
  id: number;
  code: string;
  name: string;
  description: string;
  productCount: number;
}

export interface StoreB2bTier {
  minQty: number;
  tier1: number;
  tier2: number | null;
  tier3: number | null;
}

export interface StoreVariant {
  id: number;
  ecomProductId: number;
  productId: number;
  sku: string;
  gtin: string;
  unit: string;
  packLabel: string;
  weightGrams: number;
  retailPrice: number;
  compareAtPrice: number | null;
  b2bTiers: StoreB2bTier[];
  isActive: boolean;
}

export interface StoreComboItem {
  id: number;
  comboProductId: number;
  componentVariantId: number;
  componentSku: string;
  componentName: string;
  packLabel: string;
  quantity: number;
}

export interface StoreProduct {
  id: number;
  categoryId: number;
  categoryCode: string;
  categoryName: string;
  name: string;
  slug: string;
  shortDesc: string;
  description: string;
  uses: string;
  usageGuide: string;
  certifications: string[];
  images: string[];
  isCombo: boolean;
  defaultBatchCode: string;
  seoTitle: string;
  seoDesc: string;
  sortOrder: number;
  variants: StoreVariant[];
  comboItems: StoreComboItem[];
  traceability: StoreTraceability | null;
}

export interface StoreTraceability {
  batchCode: string;
  source: "fefo" | "default";
  lotCode: string | null;
  expiryDate: string | null;
  availableQuantity: number | null;
  traceUrl: string;
}

export interface TickerMetric {
  label: string;
  unit: string;
  value: number | null;
  ts: string | null;
}

export interface LiveTicker {
  status: "live" | "cached" | "stale" | "unavailable";
  updatedAt: string | null;
  message: string | null;
  temperature: TickerMetric;
  humidity: TickerMetric;
  co2: TickerMetric;
  hepaPressure: TickerMetric;
  aiCleanMold: TickerMetric;
}

export interface SeriesPoint {
  ts: string;
  value: number;
}

export interface MetricSeries {
  key: string;
  label: string;
  unit: string;
  min: number | null;
  max: number | null;
  avg: number | null;
  points: SeriesPoint[];
}

export interface StageSummary {
  stage: string;
  label: string;
  status: "completed" | "in_progress" | "not_started" | "unavailable";
  final: boolean;
  windowStart: string | null;
  windowEnd: string | null;
  targetCelsius: number | null;
  minutesAtTarget: number | null;
  series: MetricSeries[];
  sha256: string | null;
  verified: boolean | null;
  source: "snapshot" | "thingsboard" | null;
  message: string | null;
}

export interface BatchIotSummary {
  batchCode: string;
  generatedAt: string;
  complete: boolean;
  sha256: string | null;
  traceUrl: string;
  stages: StageSummary[];
}

export interface StoreCatalogFilter {
  categoryCode: string;
  uses: string;
  certification: string;
  weightGrams: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  inStockOnly: boolean;
  search: string;
}

export interface StoreCartItemDto {
  id: number;
  variant_id: number;
  product_id: number;
  ecom_product_id: number;
  slug: string;
  name: string;
  pack_label: string;
  sku: string;
  image: string | null;
  is_combo: boolean;
  unit_price: string | number;
  quantity: number;
  line_total: string | number;
}

export interface StoreCartDto {
  session_id: string | null;
  customer_id: number | null;
  total_items: number;
  subtotal: string | number;
  items: StoreCartItemDto[];
}

export interface StoreReservedAllocationDto {
  id: number;
  variant_id: number;
  product_id: number;
  sku: string;
  lot_id: number;
  lot_code: string;
  quantity: string | number;
  expires_at: string;
}

export interface StoreCartReserveDto {
  reservation_token: string;
  expires_at: string;
  ttl_seconds: number;
  allocations: StoreReservedAllocationDto[];
}

export interface StoreCartItem {
  itemId?: number;
  productId: number;
  slug: string;
  name: string;
  image: string;
  variantId: number;
  packLabel: string;
  sku: string;
  unitPrice: number;
  quantity: number;
}

export interface StoreCartReservation {
  reservationToken: string;
  expiresAt: string;
  ttlSeconds: number;
  lotCodes: string[];
}
