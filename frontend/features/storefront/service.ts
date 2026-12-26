import { apiRequest } from "@/shared/http";
import { resolveProductImage } from "./productImage";
import type {
  BatchIotSummary,
  BatchIotSummaryDto,
  LiveTicker,
  LiveTickerDto,
  StageSummary,
  StageSummaryDto,
  StoreB2bTier,
  StoreB2bTierDto,
  StoreCartDto,
  StoreCartItem,
  StoreCartReservation,
  StoreCartReserveDto,
  StoreCatalogFilter,
  StoreCategory,
  StoreCategoryDto,
  StoreComboItem,
  StoreComboItemDto,
  StoreProduct,
  StoreProductDto,
  StoreTraceability,
  StoreTraceabilityDto,
  StoreVariant,
  StoreVariantDto,
} from "./types";

function toCategory(d: StoreCategoryDto): StoreCategory {
  return {
    id: d.id,
    code: d.code,
    name: d.name,
    description: d.description ?? "",
    productCount: d.product_count,
  };
}

function toTier(d: StoreB2bTierDto): StoreB2bTier {
  return {
    minQty: d.min_qty,
    tier1: Number(d.tier_1),
    tier2: d.tier_2 !== null ? Number(d.tier_2) : null,
    tier3: d.tier_3 !== null ? Number(d.tier_3) : null,
  };
}

function toVariant(d: StoreVariantDto): StoreVariant {
  return {
    id: d.id,
    ecomProductId: d.ecom_product_id,
    productId: d.product_id,
    sku: d.sku,
    gtin: d.gtin ?? "",
    unit: d.unit,
    packLabel: d.pack_label,
    weightGrams: d.weight_grams,
    retailPrice: Number(d.retail_price),
    compareAtPrice: d.compare_at_price !== null ? Number(d.compare_at_price) : null,
    b2bTiers: (d.b2b_tiers ?? []).map(toTier),
    isActive: d.is_active,
  };
}

function toComboItem(d: StoreComboItemDto): StoreComboItem {
  return {
    id: d.id,
    comboProductId: d.combo_product_id,
    componentVariantId: d.component_variant_id,
    componentSku: d.component_sku,
    componentName: d.component_name,
    packLabel: d.pack_label,
    quantity: d.quantity,
  };
}

function toTraceability(d: StoreTraceabilityDto | null | undefined): StoreTraceability | null {
  if (!d) return null;
  return {
    batchCode: d.batch_code,
    source: d.source,
    lotCode: d.lot_code,
    expiryDate: d.expiry_date,
    availableQuantity:
      d.available_quantity !== null && d.available_quantity !== undefined
        ? Number(d.available_quantity)
        : null,
    traceUrl: d.trace_url,
  };
}

function toProduct(d: StoreProductDto): StoreProduct {
  return {
    id: d.id,
    categoryId: d.category_id,
    categoryCode: d.category_code,
    categoryName: d.category_name,
    name: d.name,
    slug: d.slug,
    shortDesc: d.short_desc ?? "",
    description: d.description ?? "",
    uses: d.uses ?? "",
    usageGuide: d.usage_guide ?? "",
    certifications: d.certifications ?? [],
    images: d.images ?? [],
    isCombo: d.is_combo,
    defaultBatchCode: d.default_batch_code ?? "",
    seoTitle: d.seo_title ?? "",
    seoDesc: d.seo_desc ?? "",
    sortOrder: d.sort_order,
    variants: (d.variants ?? []).map(toVariant),
    comboItems: (d.combo_items ?? []).map(toComboItem),
    traceability: toTraceability(d.traceability),
  };
}

function toStage(d: StageSummaryDto): StageSummary {
  return {
    stage: d.stage,
    label: d.label,
    status: d.status,
    final: d.final,
    windowStart: d.window_start,
    windowEnd: d.window_end,
    targetCelsius: d.target_celsius,
    minutesAtTarget: d.minutes_at_target,
    series: d.series ?? [],
    sha256: d.sha256,
    verified: d.verified,
    source: d.source,
    message: d.message,
  };
}

export async function listPublicCategories(): Promise<StoreCategory[]> {
  const rows = await apiRequest<StoreCategoryDto[]>("GET", "/ecom/categories");
  return rows.map(toCategory);
}

export async function listPublicProducts(filter: Partial<StoreCatalogFilter> = {}): Promise<StoreProduct[]> {
  const params = new URLSearchParams();
  if (filter.categoryCode?.trim()) params.set("category_code", filter.categoryCode.trim());
  if (filter.uses?.trim()) params.set("uses", filter.uses.trim());
  if (filter.certification?.trim()) params.set("certification", filter.certification.trim());
  if (filter.weightGrams !== undefined && filter.weightGrams !== null) {
    params.set("weight_grams", String(filter.weightGrams));
  }
  if (filter.minPrice !== undefined && filter.minPrice !== null) {
    params.set("min_price", String(filter.minPrice));
  }
  if (filter.maxPrice !== undefined && filter.maxPrice !== null) {
    params.set("max_price", String(filter.maxPrice));
  }
  if (filter.inStockOnly) params.set("in_stock_only", "true");
  if (filter.search?.trim()) params.set("search", filter.search.trim());
  const qs = params.toString();
  const rows = await apiRequest<StoreProductDto[]>("GET", `/ecom/products${qs ? `?${qs}` : ""}`);
  return rows.map(toProduct);
}

export async function getPublicProductBySlug(slug: string): Promise<StoreProduct> {
  const row = await apiRequest<StoreProductDto>("GET", `/ecom/products/${encodeURIComponent(slug)}`);
  return toProduct(row);
}

export async function getLiveIotTicker(): Promise<LiveTicker> {
  const d = await apiRequest<LiveTickerDto>("GET", "/iot/live-ticker");
  return {
    status: d.status,
    updatedAt: d.updated_at,
    message: d.message,
    temperature: d.temperature,
    humidity: d.humidity,
    co2: d.co2,
    hepaPressure: d.hepa_pressure,
    aiCleanMold: d.ai_clean_mold,
  };
}

export async function getBatchIotSummary(batchCode: string): Promise<BatchIotSummary> {
  const d = await apiRequest<BatchIotSummaryDto>(
    "GET",
    `/iot/batches/${encodeURIComponent(batchCode)}/summary`,
  );
  return {
    batchCode: d.batch_code,
    generatedAt: d.generated_at,
    complete: d.complete,
    sha256: d.sha256,
    traceUrl: d.trace_url,
    stages: (d.stages ?? []).map(toStage),
  };
}

// ---------------- Giỏ hàng & Giữ chỗ 15 phút (T07) ----------------
function mapCartDto(d: StoreCartDto): { sessionId: string | null; items: StoreCartItem[] } {
  return {
    sessionId: d.session_id,
    items: (d.items ?? []).map((it) => ({
      itemId: it.id,
      productId: it.product_id,
      slug: it.slug,
      name: it.name,
      image: resolveProductImage({
        slug: it.slug,
        images: it.image ? [it.image] : [],
      }),
      variantId: it.variant_id,
      packLabel: it.pack_label,
      sku: it.sku,
      unitPrice: Number(it.unit_price),
      quantity: it.quantity,
    })),
  };
}

function cartHeaders(sessionId: string): Record<string, string> {
  return sessionId ? { "X-Cart-Session": sessionId } : {};
}

export async function fetchServerCart(sessionId: string) {
  const d = await apiRequest<StoreCartDto>("GET", "/ecom/cart", undefined, cartHeaders(sessionId));
  return mapCartDto(d);
}

export async function addServerCartItem(sessionId: string, variantId: number, quantity = 1) {
  const d = await apiRequest<StoreCartDto>(
    "POST",
    "/ecom/cart/items",
    { variant_id: variantId, quantity },
    cartHeaders(sessionId),
  );
  return mapCartDto(d);
}

export async function updateServerCartItem(sessionId: string, itemId: number, quantity: number) {
  const d = await apiRequest<StoreCartDto>(
    "PATCH",
    `/ecom/cart/items/${itemId}`,
    { quantity },
    cartHeaders(sessionId),
  );
  return mapCartDto(d);
}

export async function deleteServerCartItem(sessionId: string, itemId: number) {
  const d = await apiRequest<StoreCartDto>(
    "DELETE",
    `/ecom/cart/items/${itemId}`,
    undefined,
    cartHeaders(sessionId),
  );
  return mapCartDto(d);
}

export async function clearServerCart(sessionId: string) {
  const d = await apiRequest<StoreCartDto>("DELETE", "/ecom/cart", undefined, cartHeaders(sessionId));
  return mapCartDto(d);
}

export async function mergeServerCart(sessionId: string) {
  const d = await apiRequest<StoreCartDto>("POST", "/ecom/cart/merge", { session_id: sessionId });
  return mapCartDto(d);
}

export async function reserveServerCart(sessionId: string): Promise<StoreCartReservation> {
  const d = await apiRequest<StoreCartReserveDto>(
    "POST",
    "/ecom/cart/reserve",
    undefined,
    cartHeaders(sessionId),
  );
  return {
    reservationToken: d.reservation_token,
    expiresAt: d.expires_at,
    ttlSeconds: d.ttl_seconds,
    lotCodes: Array.from(new Set((d.allocations ?? []).map((a) => a.lot_code))),
  };
}
