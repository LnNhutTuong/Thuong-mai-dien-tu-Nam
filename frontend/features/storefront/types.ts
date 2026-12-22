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

export interface StoreCartItem {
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
