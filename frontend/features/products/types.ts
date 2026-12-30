// --- DTO (đúng JSON backend) ---
export interface CategoryDto {
  id: number;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  product_count: number;
}

export interface ProductDto {
  id: number;
  sku: string;
  gtin: string | null;
  name: string;
  category_id: number | null;
  category_name: string | null;
  unit: string;
  spec: string | null;
  product_type: ProductType;
  is_active: boolean;
  min_stock: string | number | null;
}

export type ProductType = "substrate_material" | "spawn_supply" | "finished_good" | "finished_packaging" | "other";

export const PRODUCT_TYPES: readonly ProductType[] = [
  "substrate_material", "spawn_supply", "finished_good", "finished_packaging", "other",
];

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  substrate_material: "Nguyên liệu trộn",
  spawn_supply: "Vật tư phôi (túi PP, nút bông)",
  finished_good: "Thành phẩm",
  finished_packaging: "Bao bì thành phẩm",
  other: "Khác",
};

/** Ô "Danh mục" trong form: chỉ thành phẩm bắt buộc, vật tư phôi tùy chọn, còn lại không dùng. */
export const PRODUCT_CATEGORY_RULE: Record<ProductType, "required" | "optional" | "hidden"> = {
  substrate_material: "hidden",
  spawn_supply: "optional",
  finished_good: "required",
  finished_packaging: "hidden",
  other: "hidden",
};

/** Tiền tố SKU khi hàng không có danh mục (thành phẩm luôn lấy theo danh mục). */
export const PRODUCT_TYPE_SKU_PREFIX: Record<ProductType, string> = {
  substrate_material: "NL",
  spawn_supply: "VT",
  finished_good: "",
  finished_packaging: "BB",
  other: "KH",
};

// --- Type dùng trong UI ---
export interface Category {
  id: number;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  productCount: number;
}

export interface Product {
  id: number;
  sku: string;
  gtin: string;
  name: string;
  categoryId: number | null;
  /** "" = không có danh mục */
  categoryName: string;
  unit: string;
  spec: string;
  productType: ProductType;
  isActive: boolean;
  minStock: number | null;
}

// --- Dữ liệu form ---
export interface CategoryInput {
  code: string;
  name: string;
  description: string;
  isActive: boolean;
}

export interface ProductInput {
  sku: string;
  gtin: string;
  name: string;
  categoryId: number | null;
  unit: string;
  spec: string;
  productType: ProductType;
  isActive: boolean;
  /** null = không theo dõi tồn tối thiểu */
  minStock: number | null;
}

export interface ProductFilter {
  categoryId: number | null;
  search: string;
}

export type ActionResult = { ok: true } | { ok: false; error: string };

// --- BOM đóng gói ---
export interface PackagingBomDto {
  id: number;
  product_id: number;
  sku: string;
  product_name: string;
  unit: string;
  base_quantity: number;
  items: { product_id: number; sku: string; product_name: string; unit: string; quantity: string | number }[];
}

export interface PackagingBom {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  unit: string;
  baseQuantity: number;
  items: { productId: number; sku: string; productName: string; unit: string; quantity: number }[];
}

export interface PackagingBomInput {
  productId: number;
  baseQuantity: number;
  items: { productId: number; quantity: number }[];
}
