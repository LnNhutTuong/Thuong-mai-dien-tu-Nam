import { apiRequest } from "@/shared/http";
import type {
  Category, CategoryDto, CategoryInput, PackagingBom, PackagingBomDto, PackagingBomInput,
  Product, ProductDto, ProductFilter, ProductInput,
} from "./types";

function toCategory(d: CategoryDto): Category {
  return { id: d.id, code: d.code, name: d.name, description: d.description ?? "", isActive: d.is_active, productCount: d.product_count };
}

function toProduct(d: ProductDto): Product {
  return {
    id: d.id, sku: d.sku, gtin: d.gtin ?? "", name: d.name, categoryId: d.category_id,
    categoryName: d.category_name ?? "", unit: d.unit, spec: d.spec ?? "",
    productType: d.product_type, isActive: d.is_active,
    minStock: d.min_stock === null ? null : Number(d.min_stock),
  };
}

const categoryBody = (i: CategoryInput) => ({ code: i.code, name: i.name, description: i.description || null, is_active: i.isActive });
const productBody = (i: ProductInput) => ({
  sku: i.sku, gtin: i.gtin || null, name: i.name, category_id: i.categoryId,
  unit: i.unit, spec: i.spec || null, product_type: i.productType, is_active: i.isActive,
  min_stock: i.minStock,
});

export async function listCategories(): Promise<Category[]> {
  return (await apiRequest<CategoryDto[]>("GET", "/product-categories")).map(toCategory);
}
export async function createCategory(input: CategoryInput): Promise<Category> {
  return toCategory(await apiRequest<CategoryDto>("POST", "/product-categories", categoryBody(input)));
}
export async function updateCategory(id: number, input: CategoryInput): Promise<Category> {
  return toCategory(await apiRequest<CategoryDto>("PUT", `/product-categories/${id}`, categoryBody(input)));
}
export async function deleteCategory(id: number): Promise<void> {
  await apiRequest<void>("DELETE", `/product-categories/${id}`);
}

export async function listProducts(filter: ProductFilter): Promise<Product[]> {
  const params = new URLSearchParams();
  if (filter.categoryId !== null) params.set("category_id", String(filter.categoryId));
  if (filter.search.trim()) params.set("search", filter.search.trim());
  const qs = params.toString();
  return (await apiRequest<ProductDto[]>("GET", `/products${qs ? `?${qs}` : ""}`)).map(toProduct);
}
export async function createProduct(input: ProductInput): Promise<Product> {
  return toProduct(await apiRequest<ProductDto>("POST", "/products", productBody(input)));
}
export async function updateProduct(id: number, input: ProductInput): Promise<Product> {
  return toProduct(await apiRequest<ProductDto>("PUT", `/products/${id}`, productBody(input)));
}
export async function deleteProduct(id: number): Promise<void> {
  await apiRequest<void>("DELETE", `/products/${id}`);
}

function toBom(d: PackagingBomDto): PackagingBom {
  return {
    id: d.id, productId: d.product_id, sku: d.sku, productName: d.product_name, unit: d.unit,
    baseQuantity: d.base_quantity,
    items: d.items.map((i) => ({
      productId: i.product_id, sku: i.sku, productName: i.product_name, unit: i.unit, quantity: Number(i.quantity),
    })),
  };
}
const bomBody = (i: PackagingBomInput) => ({
  product_id: i.productId, base_quantity: i.baseQuantity,
  items: i.items.map((line) => ({ product_id: line.productId, quantity: line.quantity })),
});

export async function listPackagingBoms(): Promise<PackagingBom[]> {
  return (await apiRequest<PackagingBomDto[]>("GET", "/packaging-boms")).map(toBom);
}
export async function createPackagingBom(input: PackagingBomInput): Promise<PackagingBom> {
  return toBom(await apiRequest<PackagingBomDto>("POST", "/packaging-boms", bomBody(input)));
}
export async function updatePackagingBom(id: number, input: PackagingBomInput): Promise<PackagingBom> {
  return toBom(await apiRequest<PackagingBomDto>("PUT", `/packaging-boms/${id}`, bomBody(input)));
}
export async function deletePackagingBom(id: number): Promise<void> {
  await apiRequest<void>("DELETE", `/packaging-boms/${id}`);
}
