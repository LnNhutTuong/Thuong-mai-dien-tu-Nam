// --- DTO (đúng JSON backend ecom_catalog + danh mục/SKU dùng chung) ---
export interface B2bTierDto {
  min_qty: number;
  tier_1: string;
  tier_2: string | null;
  tier_3: string | null;
}

export interface VariantDto {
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
  b2b_tiers: B2bTierDto[];
  is_active: boolean;
}

export interface ComboItemDto {
  id: number;
  combo_product_id: number;
  component_variant_id: number;
  component_sku: string;
  component_name: string;
  pack_label: string;
  quantity: number;
}

export interface EcomProductDto {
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
  variants: VariantDto[];
  combo_items: ComboItemDto[];
}

export interface EcomCategoryOptionDto {
  id: number;
  code: string;
  name: string;
  is_active: boolean;
}

export interface SkuOptionDto {
  id: number;
  sku: string;
  name: string;
  unit: string;
  spec: string | null;
  is_active: boolean;
}

// --- Type dùng trong UI (camelCase) ---
export interface B2bTier {
  minQty: number;
  tier1: number;
  tier2: number | null;
  tier3: number | null;
}

export interface ProductVariant {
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
  b2bTiers: B2bTier[];
  isActive: boolean;
}

export interface ComboItem {
  id: number;
  comboProductId: number;
  componentVariantId: number;
  componentSku: string;
  componentName: string;
  packLabel: string;
  quantity: number;
}

export interface EcomProduct {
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
  isPublished: boolean;
  variants: ProductVariant[];
  comboItems: ComboItem[];
}

export interface EcomCategoryOption {
  id: number;
  code: string;
  name: string;
}

export interface SkuOption {
  id: number;
  sku: string;
  name: string;
  unit: string;
  spec: string;
}

// --- Dữ liệu form & bộ lọc ---
export interface EcomProductInput {
  categoryId: number;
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
  isPublished: boolean;
}

export interface VariantInput {
  productId: number;
  packLabel: string;
  weightGrams: number;
  retailPrice: number;
  compareAtPrice: number | null;
  b2bTiers: B2bTier[];
  isActive: boolean;
}

export interface ComboItemInput {
  componentVariantId: number;
  quantity: number;
}

export interface EcomProductFilter {
  categoryId: number | null;
  search: string;
}

export type ActionResult = { ok: true } | { ok: false; error: string };
