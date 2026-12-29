export type ActionResult = { ok: true } | { ok: false; error: string };

export interface InventoryLotDto {
  id: number;
  lot_code: string;
  product_id: number;
  sku: string;
  product_name: string;
  product_type: string;
  unit: string;
  warehouse_id: number;
  warehouse_code: string;
  warehouse_name: string;
  warehouse_kind: string;
  bin_id: number | null;
  bin_code: string | null;
  production_batch_id: number | null;
  production_batch_code: string | null;
  initial_quantity: string | number;
  quantity_on_hand: string | number;
  reserved_quantity: string | number;
  available_quantity: string | number;
  received_date: string;
  mfg_date: string | null;
  expiry_date: string | null;
  supplier_name: string | null;
  note: string | null;
  document_no: string | null;
  unit_cost: string | number | null;
  average_cost: string | number | null;
  packaging_issued: boolean;
  created_by_id: number;
  created_at: string;
}

export interface InventoryLot {
  id: number;
  lotCode: string;
  productId: number;
  sku: string;
  productName: string;
  productType: string;
  unit: string;
  warehouseId: number;
  warehouseCode: string;
  warehouseName: string;
  warehouseKind: string;
  binId: number | null;
  binCode: string | null;
  productionBatchId: number | null;
  productionBatchCode: string | null;
  initialQuantity: number;
  quantityOnHand: number;
  reservedQuantity: number;
  availableQuantity: number;
  receivedDate: string;
  mfgDate: string | null;
  expiryDate: string | null;
  supplierName: string | null;
  note: string | null;
  documentNo: string | null;
  unitCost: number | null;
  averageCost: number | null;
  packagingIssued: boolean;
  createdById: number;
  createdAt: string;
}

export interface StockMovementDto {
  id: number;
  lot_id: number;
  lot_code: string;
  product_id: number;
  sku: string;
  product_name: string;
  unit: string;
  warehouse_name: string;
  movement_type: string;
  quantity: string | number;
  balance_after: string | number;
  reference_type: string | null;
  reference_id: string | null;
  note: string | null;
  created_by_id: number | null;
  created_by_name: string;
  created_at: string;
}

export interface StockMovement {
  id: number;
  lotId: number;
  lotCode: string;
  productId: number;
  sku: string;
  productName: string;
  unit: string;
  warehouseName: string;
  movementType: string;
  quantity: number;
  balanceAfter: number;
  referenceType: string | null;
  referenceId: string | null;
  note: string | null;
  createdById: number | null;
  createdByName: string;
  createdAt: string;
}

export interface InventoryFormOptionsDto {
  products: { id: number; sku: string; name: string; unit: string; product_type: string }[];
  warehouses: { id: number; code: string; name: string; kind: string }[];
  bins: { id: number; warehouse_id: number; code: string }[];
  batches: { id: number; batch_code: string; formula_name: string; actual_end_date: string | null }[];
}

export interface InventoryFormOptions {
  products: { id: number; sku: string; name: string; unit: string; productType: string }[];
  warehouses: { id: number; code: string; name: string; kind: string }[];
  bins: { id: number; warehouseId: number; code: string }[];
  batches: { id: number; batchCode: string; formulaName: string; actualEndDate: string | null }[];
}

export interface ReceiveLotInput {
  productId: number;
  warehouseId: number;
  binId: number | null;
  productionBatchId: number | null;
  lotCode: string | null;
  quantity: number;
  receivedDate: string;
  mfgDate: string | null;
  expiryDate: string | null;
  supplierName: string | null;
  note: string | null;
  documentNo: string | null;
  unitCost: number | null;
}

export interface UpdateLotInput {
  warehouseId: number;
  binId: number | null;
  quantity?: number;
  mfgDate: string | null;
  expiryDate: string | null;
  supplierName: string | null;
  note: string | null;
  documentNo: string | null;
  /** undefined: giữ nguyên đơn giá cũ; null: xóa đơn giá */
  unitCost?: number | null;
}

export interface FefoActionInput {
  productId: number;
  quantity: number;
  warehouseId: number | null;
  note: string | null;
}

export interface LotReservationInput {
  quantity: number;
  note: string | null;
}

export interface FefoAllocationDto {
  lot_id: number;
  lot_code: string;
  warehouse_name: string;
  bin_code: string | null;
  quantity: string | number;
  expiry_date: string | null;
  balance_after: string | number;
}

export interface FefoOperationDto {
  total_quantity: string | number;
  allocations: FefoAllocationDto[];
}

export interface LotPackagingDto {
  issued: boolean;
  has_bom: boolean;
  items: { sku: string; product_name: string; unit: string; quantity: string | number; available: string | number | null }[];
}

export interface LotPackaging {
  issued: boolean;
  hasBom: boolean;
  items: { sku: string; productName: string; unit: string; quantity: number; available: number | null }[];
}

export interface LotCartonsDto {
  lot_code: string;
  batch_code: string | null;
  unit: string;
  initial_quantity: string | number;
  cartons: { sscc: string; seq: number; quantity: string | number }[];
  test_codes: boolean;
  editable: boolean;
  sync_configured: boolean;
  synced_at: string | null;
  sync_error: string | null;
}

export interface LotCartons {
  batchCode: string | null;
  unit: string;
  initialQuantity: number;
  cartons: { sscc: string; seq: number; quantity: number }[];
  testCodes: boolean;
  editable: boolean;
  syncConfigured: boolean;
  syncedAt: string | null;
  syncError: string | null;
}

// --- Cảnh báo tồn (FR-ERP-12) ---
export interface StockAlertsDto {
  near_expiry_days: number;
  low_stock: {
    product_id: number;
    sku: string;
    product_name: string;
    product_type: string;
    unit: string;
    available_quantity: string | number;
    min_stock: string | number;
  }[];
  near_expiry: {
    lot_id: number;
    lot_code: string;
    sku: string;
    product_name: string;
    unit: string;
    warehouse_name: string;
    bin_code: string | null;
    quantity_on_hand: string | number;
    reserved_quantity: string | number;
    expiry_date: string;
    days_left: number;
  }[];
}

export interface LowStockItem {
  productId: number;
  sku: string;
  productName: string;
  unit: string;
  availableQuantity: number;
  minStock: number;
}

export interface NearExpiryLot {
  lotId: number;
  lotCode: string;
  sku: string;
  productName: string;
  unit: string;
  warehouseName: string;
  binCode: string | null;
  quantityOnHand: number;
  reservedQuantity: number;
  expiryDate: string;
  daysLeft: number;
}

export interface StockAlerts {
  nearExpiryDays: number;
  lowStock: LowStockItem[];
  nearExpiry: NearExpiryLot[];
}
