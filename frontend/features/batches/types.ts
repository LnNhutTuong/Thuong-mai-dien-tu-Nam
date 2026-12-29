export interface FormulaProductDto {
  id: number;
  sku: string;
  name: string;
  unit: string;
  product_type: "substrate_material" | "spawn_supply";
}

export interface FormulaItemDto {
  id: number;
  product_id: number;
  sku: string;
  product_name: string;
  unit: string;
  quantity: string | number;
  position: number;
}

export interface SubstrateFormulaDto {
  id: number;
  name: string;
  base_bag_count: number;
  items: FormulaItemDto[];
}

export interface FormulaProduct {
  id: number;
  sku: string;
  name: string;
  unit: string;
  productType: "substrate_material" | "spawn_supply";
}

export interface FormulaItem {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  unit: string;
  quantity: number;
  position: number;
}

export interface SubstrateFormula {
  id: number;
  name: string;
  baseBagCount: number;
  items: FormulaItem[];
}

export interface FormulaItemInput {
  productId: number;
  quantity: number;
}

export interface SubstrateFormulaInput {
  name: string;
  baseBagCount: number;
  items: FormulaItemInput[];
}

export type ActionResult = { ok: true } | { ok: false; error: string };

export type BatchStatus =
  | "phoi_tron"
  | "hap_121"
  | "uom_soi"
  | "ra_qua_the"
  | "thu_hoach"
  | "say_lanh_dong_goi";

export const BATCH_STAGES: readonly { code: BatchStatus; label: string }[] = [
  { code: "phoi_tron", label: "Phối trộn" },
  { code: "hap_121", label: "Hấp 121°C" },
  { code: "uom_soi", label: "Ươm sợi" },
  { code: "ra_qua_the", label: "Ra quả thể" },
  { code: "thu_hoach", label: "Thu hoạch" },
  { code: "say_lanh_dong_goi", label: "Sấy lạnh & Đóng gói" },
];

export interface BatchItemDto {
  id: number;
  product_id: number;
  sku: string;
  product_name: string;
  unit: string;
  base_quantity: string | number;
  required_quantity: string | number;
  position: number;
}

export interface BatchStageLogDto {
  id: number;
  from_status: BatchStatus | null;
  to_status: BatchStatus;
  changed_by_id: number;
  changed_by_name: string;
  changed_at: string;
  rejected_bags: number;
  note: string | null;
}

export type Contaminant = "trichoderma" | "moc_den";

export const CONTAMINANTS: readonly { code: Contaminant; label: string }[] = [
  { code: "trichoderma", label: "Mốc xanh (Trichoderma)" },
  { code: "moc_den", label: "Mốc đen" },
];

/** Số dãy kệ treo của nhà nấm chuẩn. */
export const SHELF_ROW_COUNT = 7;

export interface BatchDiscardDto {
  id: number;
  quantity: number;
  contaminant: Contaminant;
  contaminant_label: string;
  shelf_row: number;
  note: string | null;
  created_by_name: string;
  created_at: string;
}

export interface BatchDiscard {
  id: number;
  quantity: number;
  contaminant: Contaminant;
  contaminantLabel: string;
  shelfRow: number;
  note: string | null;
  createdByName: string;
  createdAt: string;
}

export interface BatchDiscardInput {
  quantity: number;
  contaminant: Contaminant;
  shelfRow: number;
  note: string | null;
  photoBase64: string;
}

export interface BatchHarvestDto {
  id: number;
  harvest_date: string;
  fresh_kg: string | number;
  note: string | null;
  drying_run_id: number | null;
  created_by_name: string;
}

export interface BatchDryingRunDto {
  id: number;
  started_date: string;
  duration_hours: string | number;
  temperature_c: string | number;
  final_moisture_percent: string | number;
  fresh_kg: string | number;
  dry_kg: string | number;
  fresh_to_dry_ratio: string | number;
  temperature_ok: boolean;
  moisture_ok: boolean;
  note: string | null;
  created_by_name: string;
}

export interface ProductionBatchDto {
  id: number;
  batch_code: string;
  formula_id: number;
  formula_name: string;
  strain_source: string | null;
  bag_count: number;
  rejected_bag_count: number;
  active_bag_count: number;
  loss_rate_percent: string | number;
  loss_warning: boolean;
  status: BatchStatus;
  status_label: string;
  warehouse_id: number | null;
  warehouse_name: string | null;
  bin_id: number | null;
  bin_code: string | null;
  assignee_id: number | null;
  assignee_name: string | null;
  start_date: string;
  expected_end_date: string | null;
  actual_end_date: string | null;
  fresh_yield_kg: string | number | null;
  dry_yield_kg: string | number | null;
  note: string | null;
  materials_issued: boolean;
  created_by_id: number;
  created_at: string;
  updated_at: string;
  items: BatchItemDto[];
  stage_logs: BatchStageLogDto[];
  discards: BatchDiscardDto[];
  harvests: BatchHarvestDto[];
  drying_runs: BatchDryingRunDto[];
}

export interface BatchItem {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  unit: string;
  baseQuantity: number;
  requiredQuantity: number;
  position: number;
}

export interface BatchStageLog {
  id: number;
  fromStatus: BatchStatus | null;
  toStatus: BatchStatus;
  changedById: number;
  changedByName: string;
  changedAt: string;
  rejectedBags: number;
  note: string | null;
}

export interface BatchHarvest {
  id: number;
  harvestDate: string;
  freshKg: number;
  note: string | null;
  dryingRunId: number | null;
  createdByName: string;
}

export interface BatchDryingRun {
  id: number;
  startedDate: string;
  durationHours: number;
  temperatureC: number;
  finalMoisturePercent: number;
  freshKg: number;
  dryKg: number;
  freshToDryRatio: number;
  temperatureOk: boolean;
  moistureOk: boolean;
  note: string | null;
  createdByName: string;
}

export interface BatchHarvestInput {
  harvestDate: string;
  freshKg: number;
  note: string | null;
}

export interface BatchDryingRunInput {
  harvestIds: number[];
  startedDate: string;
  durationHours: number;
  temperatureC: number;
  finalMoisturePercent: number;
  dryKg: number;
  note: string | null;
}

export interface ProductionBatch {
  id: number;
  batchCode: string;
  formulaId: number;
  formulaName: string;
  strainSource: string | null;
  bagCount: number;
  rejectedBagCount: number;
  activeBagCount: number;
  lossRatePercent: number;
  lossWarning: boolean;
  status: BatchStatus;
  statusLabel: string;
  warehouseId: number | null;
  warehouseName: string | null;
  binId: number | null;
  binCode: string | null;
  assigneeId: number | null;
  assigneeName: string | null;
  startDate: string;
  expectedEndDate: string | null;
  actualEndDate: string | null;
  freshYieldKg: number | null;
  dryYieldKg: number | null;
  note: string | null;
  materialsIssued: boolean;
  createdById: number;
  createdAt: string;
  updatedAt: string;
  items: BatchItem[];
  stageLogs: BatchStageLog[];
  discards: BatchDiscard[];
  harvests: BatchHarvest[];
  dryingRuns: BatchDryingRun[];
}

export interface BatchCreateInput {
  formulaId: number;
  strainSource: string;
  bagCount: number;
  warehouseId: number | null;
  binId: number | null;
  assigneeId: number | null;
  startDate: string;
  expectedEndDate: string | null;
  note: string | null;
}

export interface BatchUpdateInput {
  strainSource?: string | null;
  warehouseId: number | null;
  binId: number | null;
  assigneeId: number | null;
  expectedEndDate: string | null;
  actualEndDate: string | null;
  note: string | null;
}

export interface BatchAdvanceInput {
  toStatus: BatchStatus;
  rejectedBags: number;
  actualEndDate: string | null;
  note: string | null;
}

export interface BatchFormOptionsDto {
  warehouses: { id: number; code: string; name: string }[];
  bins: { id: number; warehouse_id: number; code: string }[];
  assignees: { id: number; full_name: string; email: string }[];
}

export interface BatchFormOptions {
  warehouses: { id: number; code: string; name: string }[];
  bins: { id: number; warehouseId: number; code: string }[];
  assignees: { id: number; fullName: string; email: string }[];
}
