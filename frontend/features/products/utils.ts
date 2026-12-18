/**
 * Normalize Vietnamese text into uppercase snake_case suitable for codes/SKUs.
 */
export function toUpperSnakeCode(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Abbreviate a category code or name:
 * - Single word: keep up to the first 3 characters (e.g. NAM -> NAM, KHAC -> KHA).
 * - Multiple words: take the first letter of each word (e.g. NGUYEN_LIEU -> NL).
 */
export function abbreviateCategoryCode(categoryCodeOrName: string): string {
  const parts = toUpperSnakeCode(categoryCodeOrName).split("_").filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0].slice(0, 3);
  return parts.map((part) => part[0]).join("");
}

/**
 * Normalize Vietnamese text into uppercase, keeping dots (e.g. 1.2kg -> 1.2KG) for SKU specs.
 */
export function formatSkuSpec(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toUpperCase()
    .replace(/[^A-Z0-9.]+/g, "_")
    .replace(/^[_.]+|[_.]+$/g, "");
}

export interface ProductSkuParams {
  categoryCodeOrName: string;
  name: string;
  spec: string;
  existingSkus?: readonly string[];
}

/**
 * Build a standardized SKU:
 * VCD-<CATEGORY_ABBR>(-<SPEC>), adding a product name or sequence when needed for uniqueness.
 */
export function generateProductSku({
  categoryCodeOrName,
  name,
  spec,
  existingSkus = [],
}: ProductSkuParams): string {
  const categoryPart = abbreviateCategoryCode(categoryCodeOrName);
  if (!categoryPart) return "";

  const specPart = formatSkuSpec(spec).slice(0, 15);
  const base = ["VCD", categoryPart.slice(0, 8), specPart].filter(Boolean).join("-").slice(0, 50);
  const namePart = toUpperSnakeCode(name).slice(0, 20) || "ITEM";
  const used = new Set(existingSkus.map((sku) => sku.toUpperCase()));
  const append = (stem: string, suffix: string) => {
    const tail = suffix.slice(0, 24);
    const prefix = stem.slice(0, Math.max(1, 50 - tail.length - 1));
    return `${prefix}-${tail}`;
  };

  // SKU chỉ có danh mục sẽ quá chung chung khi hàng hóa chưa có quy cách.
  const initial = specPart ? base : append(base, namePart);
  if (!used.has(initial)) return initial;

  const named = append(base, namePart);
  if (!used.has(named)) return named;
  for (let sequence = 2; ; sequence += 1) {
    const candidate = append(named, String(sequence));
    if (!used.has(candidate)) return candidate;
  }
}
