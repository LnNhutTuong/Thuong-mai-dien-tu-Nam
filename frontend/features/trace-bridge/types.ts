export type TraceState = "not_sent" | "failed" | "sent" | "outdated";
export type NbcStatus = "pending" | "synced" | "rejected";

export interface TraceBatchDto {
  batch_id: number;
  batch_code: string;
  formula_name: string;
  dry_yield_kg: string | null;
  finished_lot_count: number;
  blocker: string | null;
  state: TraceState;
  simulated: boolean;
  sent_at: string | null;
  sent_by_name: string | null;
  error: string | null;
  nbc_status: NbcStatus | null;
  nbc_receipt_id: string | null;
  nbc_message: string | null;
  nbc_updated_at: string | null;
}

export interface TraceListDto {
  configured: boolean;
  can_send: boolean;
  can_simulate: boolean;
  items: TraceBatchDto[];
}

export interface TraceBatch {
  batchId: number;
  batchCode: string;
  formulaName: string;
  dryYieldKg: string | null;
  finishedLotCount: number;
  /** Lý do chưa được gửi: lô chưa chốt sản lượng */
  blocker: string | null;
  state: TraceState;
  /** Lần gửi gần nhất là giả lập, không có dữ liệu nào rời hệ thống */
  simulated: boolean;
  sentAt: string | null;
  sentByName: string | null;
  error: string | null;
  nbcStatus: NbcStatus | null;
  nbcReceiptId: string | null;
  nbcMessage: string | null;
  nbcUpdatedAt: string | null;
}

export interface TraceList {
  configured: boolean;
  canSend: boolean;
  canSimulate: boolean;
  items: TraceBatch[];
}

/** Đúng nội dung gửi sang Dự án 3, giữ nguyên tên trường để hai bên đối chiếu */
export interface BatchProfile {
  batch_code: string;
  formula_name: string;
  /** Chỉ có với lô đã ghi nguồn giống */
  strain_source?: string;
  assignee_name: string | null;
  start_date: string | null;
  actual_end_date: string | null;
  bag_count: number;
  rejected_bag_count: number;
  loss_percent: string;
  fresh_yield_kg: string | null;
  dry_yield_kg: string | null;
  materials: {
    sku: string;
    name: string;
    unit: string;
    required_quantity: string;
    source_lots: { lot_code: string; supplier_name: string | null; quantity: string }[];
  }[];
  stages: { stage: string; name: string; at: string }[];
  discards: { date: string; quantity: number; contaminant: string; shelf_row: number }[];
  harvests: { date: string; fresh_kg: string }[];
  drying_runs: {
    date: string;
    duration_hours: string;
    temperature_c: string;
    final_moisture_percent: string;
    dry_kg: string;
  }[];
  finished_lots: {
    lot_code: string;
    sku: string;
    product_name: string;
    unit: string;
    quantity: string;
    expiry_date: string | null;
    test_codes: boolean;
    cartons: { sscc: string; seq: number; quantity: string }[];
  }[];
}

export interface TraceProfileDto {
  batch_code: string;
  blocker: string | null;
  profile: BatchProfile;
}

export interface TraceProfile {
  batchCode: string;
  blocker: string | null;
  data: BatchProfile;
}
