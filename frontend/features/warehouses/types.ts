export type WarehouseKind = "raw_material" | "packaging" | "finished_goods_cold" | "defective";

export const WAREHOUSE_KINDS: readonly WarehouseKind[] = [
  "raw_material",
  "packaging",
  "finished_goods_cold",
  "defective",
];

export const WAREHOUSE_KIND_LABELS: Record<WarehouseKind, string> = {
  raw_material: "Kho nguyên liệu",
  packaging: "Kho bao bì / tem",
  finished_goods_cold: "Kho thành phẩm lạnh",
  defective: "Kho hàng lỗi / hủy",
};

// --- DTO (đúng JSON backend) ---
export interface WarehouseDto {
  id: number;
  code: string;
  name: string;
  kind: WarehouseKind;
  description: string | null;
  is_active: boolean;
  bin_count: number;
}

export interface BinDto {
  id: number;
  warehouse_id: number;
  code: string;
  description: string | null;
  is_active: boolean;
}

// --- Type dùng trong UI ---
export interface Warehouse {
  id: number;
  code: string;
  name: string;
  kind: WarehouseKind;
  description: string;
  isActive: boolean;
  binCount: number;
}

export interface Bin {
  id: number;
  warehouseId: number;
  code: string;
  description: string;
  isActive: boolean;
}

// --- Dữ liệu form ---
export interface WarehouseInput {
  code: string;
  name: string;
  kind: WarehouseKind;
  description: string;
  isActive: boolean;
}

export interface BinInput {
  code: string;
  description: string;
  isActive: boolean;
}

/** Kết quả của thao tác ghi (thêm/sửa/xóa). */
export type ActionResult = { ok: true } | { ok: false; error: string };
