import { apiRequest } from "@/shared/http";
import type {
  B2bTier,
  B2bTierDto,
  ComboItem,
  ComboItemDto,
  ComboItemInput,
  EcomCategoryOption,
  EcomCategoryOptionDto,
  EcomProduct,
  EcomProductDto,
  EcomProductFilter,
  EcomProductInput,
  ProductVariant,
  SkuOption,
  SkuOptionDto,
  VariantDto,
  VariantInput,
} from "./types";

function toTier(d: B2bTierDto): B2bTier {
  return {
    minQty: d.min_qty,
    tier1: Number(d.tier_1),
    tier2: d.tier_2 !== null ? Number(d.tier_2) : null,
    tier3: d.tier_3 !== null ? Number(d.tier_3) : null,
  };
}

function toVariant(d: VariantDto): ProductVariant {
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

function toComboItem(d: ComboItemDto): ComboItem {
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

function toEcomProduct(d: EcomProductDto): EcomProduct {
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
    isPublished: d.is_published,
    variants: (d.variants ?? []).map(toVariant),
    comboItems: (d.combo_items ?? []).map(toComboItem),
  };
}

const ecomProductBody = (i: EcomProductInput) => ({
  category_id: i.categoryId,
  name: i.name,
  slug: i.slug,
  short_desc: i.shortDesc || null,
  description: i.description || null,
  uses: i.uses || null,
  usage_guide: i.usageGuide || null,
  certifications: i.certifications,
  images: i.images,
  is_combo: i.isCombo,
  default_batch_code: i.defaultBatchCode || null,
  seo_title: i.seoTitle || null,
  seo_desc: i.seoDesc || null,
  sort_order: i.sortOrder,
  is_published: i.isPublished,
});

const variantBody = (i: VariantInput) => ({
  product_id: i.productId,
  pack_label: i.packLabel,
  weight_grams: i.weightGrams,
  retail_price: i.retailPrice.toFixed(2),
  compare_at_price: i.compareAtPrice !== null ? i.compareAtPrice.toFixed(2) : null,
  b2b_tiers: i.b2bTiers.map((t) => ({
    min_qty: t.minQty,
    tier_1: t.tier1.toFixed(2),
    tier_2: t.tier2 !== null ? t.tier2.toFixed(2) : null,
    tier_3: t.tier3 !== null ? t.tier3.toFixed(2) : null,
  })),
  is_active: i.isActive,
});

export async function listCategoryOptions(): Promise<EcomCategoryOption[]> {
  const rows = await apiRequest<EcomCategoryOptionDto[]>("GET", "/product-categories");
  return rows.filter((c) => c.is_active).map((c) => ({ id: c.id, code: c.code, name: c.name }));
}

export async function listSkuOptions(): Promise<SkuOption[]> {
  const rows = await apiRequest<SkuOptionDto[]>("GET", "/products");
  return rows
    .filter((p) => p.is_active)
    .map((p) => ({ id: p.id, sku: p.sku, name: p.name, unit: p.unit, spec: p.spec ?? "" }));
}

export async function listAdminEcomProducts(filter: EcomProductFilter): Promise<EcomProduct[]> {
  const params = new URLSearchParams();
  if (filter.categoryId !== null) params.set("category_id", String(filter.categoryId));
  if (filter.search.trim()) params.set("search", filter.search.trim());
  const qs = params.toString();
  const rows = await apiRequest<EcomProductDto[]>("GET", `/admin/ecom-products${qs ? `?${qs}` : ""}`);
  return rows.map(toEcomProduct);
}

export async function createEcomProduct(input: EcomProductInput): Promise<EcomProduct> {
  return toEcomProduct(await apiRequest<EcomProductDto>("POST", "/admin/ecom-products", ecomProductBody(input)));
}

export async function updateEcomProduct(id: number, input: EcomProductInput): Promise<EcomProduct> {
  return toEcomProduct(await apiRequest<EcomProductDto>("PUT", `/admin/ecom-products/${id}`, ecomProductBody(input)));
}

export async function deleteEcomProduct(id: number): Promise<void> {
  await apiRequest<void>("DELETE", `/admin/ecom-products/${id}`);
}

export async function createVariant(ecomProductId: number, input: VariantInput): Promise<ProductVariant> {
  return toVariant(
    await apiRequest<VariantDto>("POST", `/admin/ecom-products/${ecomProductId}/variants`, variantBody(input)),
  );
}

export async function updateVariant(variantId: number, input: VariantInput): Promise<ProductVariant> {
  return toVariant(await apiRequest<VariantDto>("PUT", `/admin/ecom-variants/${variantId}`, variantBody(input)));
}

export async function deleteVariant(variantId: number): Promise<void> {
  await apiRequest<void>("DELETE", `/admin/ecom-variants/${variantId}`);
}

export async function addComboItem(comboProductId: number, input: ComboItemInput): Promise<ComboItem> {
  return toComboItem(
    await apiRequest<ComboItemDto>("POST", `/admin/ecom-products/${comboProductId}/combo-items`, {
      component_variant_id: input.componentVariantId,
      quantity: input.quantity,
    }),
  );
}

export async function removeComboItem(comboProductId: number, itemId: number): Promise<void> {
  await apiRequest<void>("DELETE", `/admin/ecom-products/${comboProductId}/combo-items/${itemId}`);
}
