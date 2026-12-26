import type { StoreProduct } from "./types";

const IMAGE_BY_SLUG_HINT: ReadonlyArray<[string, string]> = [
  ["vien-nang", "/images/prod-vien-nang.jpg"],
  ["cao-chiet", "/images/prod-cao-vien.jpg"],
  ["combo", "/images/prod-combo.jpg"],
  ["phoi", "/images/prod-phoi.jpg"],
  ["tra-", "/images/prod-tra.jpg"],
];

const FALLBACK_BY_CATEGORY: Record<string, string> = {
  "SAY-LANH": "/images/prod-say-lanh.jpg",
  "TRA-THAO-DUOC": "/images/prod-tra.jpg",
  "CAO-VIEN": "/images/prod-cao-vien.jpg",
  "PHOI-GIONG": "/images/prod-phoi.jpg",
  COMBO: "/images/prod-combo.jpg",
};

export function resolveProductImage(
  product: Pick<StoreProduct, "slug" | "images"> & { categoryCode?: string },
  index = 0,
): string {
  if (product.images[index]) return product.images[index];
  for (const [hint, path] of IMAGE_BY_SLUG_HINT) {
    if (product.slug.includes(hint)) return path;
  }
  return (product.categoryCode ? FALLBACK_BY_CATEGORY[product.categoryCode] : undefined) ?? "/images/prod-say-lanh.jpg";
}
