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

/** Format a Date as ddmmyyyy. */
export function formatDateDdMmYyyy(date: Date = new Date()): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = String(date.getFullYear());
  return `${day}${month}${year}`;
}

export interface ProductSkuParams {
  categoryCodeOrName: string;
  name: string;
  spec: string;
  date?: Date;
}

/**
 * Build a standardized SKU:
 * <CATEGORY_ABBR>-<NAME_UPPER_SNAKE>(-<SPEC_UPPER_SNAKE>)-<ddmmyyyy>
 */
export function generateProductSku({
  categoryCodeOrName,
  name,
  spec,
  date = new Date(),
}: ProductSkuParams): string {
  const namePart = toUpperSnakeCode(name);
  if (!namePart) return "";

  const categoryPart = abbreviateCategoryCode(categoryCodeOrName);
  const specPart = toUpperSnakeCode(spec);
  const datePart = formatDateDdMmYyyy(date);

  return [categoryPart, namePart, specPart, datePart].filter(Boolean).join("-");
}
