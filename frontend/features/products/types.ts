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
  category_id: number;
  category_name: string;
  unit: string;
  spec: string | null;
  is_active: boolean;
}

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
  categoryId: number;
  categoryName: string;
  unit: string;
  spec: string;
  isActive: boolean;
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
  categoryId: number;
  unit: string;
  spec: string;
  isActive: boolean;
}

export interface ProductFilter {
  categoryId: number | null;
  search: string;
}

export type ActionResult = { ok: true } | { ok: false; error: string };
