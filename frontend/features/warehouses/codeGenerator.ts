import type { Bin, Warehouse, WarehouseKind } from "./types";

export const WAREHOUSE_KIND_PREFIXES: Record<WarehouseKind, string> = {
  raw_material: "KNL",
  packaging: "KBB",
  finished_goods_cold: "KTPL",
  defective: "KHL",
};

export const BIN_CODE_PREFIX = "Ke";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Sinh mã tăng dần dạng `<PREFIX>-001` dựa trên số lớn nhất hiện có + 1.
 */
export function nextSequentialCode(prefix: string, existingCodes: readonly string[]): string {
  const pattern = new RegExp(`^${escapeRegExp(prefix)}-(\\d+)$`, "i");
  let maxNumber = 0;

  for (const rawCode of existingCodes) {
    const match = rawCode.trim().match(pattern);
    if (!match) continue;
    const num = Number.parseInt(match[1], 10);
    if (Number.isFinite(num) && num > maxNumber) {
      maxNumber = num;
    }
  }

  return `${prefix}-${String(maxNumber + 1).padStart(3, "0")}`;
}

export function nextWarehouseCode(
  kind: WarehouseKind,
  warehouses: readonly Pick<Warehouse, "code">[],
): string {
  const prefix = WAREHOUSE_KIND_PREFIXES[kind];
  return nextSequentialCode(
    prefix,
    warehouses.map((w) => w.code),
  );
}

export function nextBinCode(bins: readonly Pick<Bin, "code">[]): string {
  return nextSequentialCode(
    BIN_CODE_PREFIX,
    bins.map((b) => b.code),
  );
}
