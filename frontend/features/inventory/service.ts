import { apiRequest } from "@/shared/http";
import type {
  FefoActionInput,
  FefoOperationDto,
  InventoryFormOptions,
  InventoryFormOptionsDto,
  InventoryLot,
  InventoryLotDto,
  LotCartons,
  LotCartonsDto,
  LotPackaging,
  LotPackagingDto,
  LotReservationInput,
  ReceiveLotInput,
  StockAlerts,
  StockAlertsDto,
  StockMovement,
  StockMovementDto,
  UpdateLotInput,
} from "./types";

function toLot(dto: InventoryLotDto): InventoryLot {
  return {
    id: dto.id,
    lotCode: dto.lot_code,
    productId: dto.product_id,
    sku: dto.sku,
    productName: dto.product_name,
    productType: dto.product_type,
    unit: dto.unit,
    warehouseId: dto.warehouse_id,
    warehouseCode: dto.warehouse_code,
    warehouseName: dto.warehouse_name,
    warehouseKind: dto.warehouse_kind,
    binId: dto.bin_id,
    binCode: dto.bin_code,
    productionBatchId: dto.production_batch_id,
    productionBatchCode: dto.production_batch_code,
    initialQuantity: Number(dto.initial_quantity),
    quantityOnHand: Number(dto.quantity_on_hand),
    reservedQuantity: Number(dto.reserved_quantity),
    availableQuantity: Number(dto.available_quantity),
    receivedDate: dto.received_date,
    mfgDate: dto.mfg_date,
    expiryDate: dto.expiry_date,
    supplierName: dto.supplier_name,
    note: dto.note,
    documentNo: dto.document_no,
    unitCost: dto.unit_cost === null ? null : Number(dto.unit_cost),
    averageCost: dto.average_cost === null ? null : Number(dto.average_cost),
    packagingIssued: dto.packaging_issued,
    createdById: dto.created_by_id,
    createdAt: dto.created_at,
  };
}

function toMovement(dto: StockMovementDto): StockMovement {
  return {
    id: dto.id,
    lotId: dto.lot_id,
    lotCode: dto.lot_code,
    productId: dto.product_id,
    sku: dto.sku,
    productName: dto.product_name,
    unit: dto.unit,
    warehouseName: dto.warehouse_name,
    movementType: dto.movement_type,
    quantity: Number(dto.quantity),
    balanceAfter: Number(dto.balance_after),
    referenceType: dto.reference_type,
    referenceId: dto.reference_id,
    note: dto.note,
    createdById: dto.created_by_id,
    createdByName: dto.created_by_name,
    createdAt: dto.created_at,
  };
}

export async function getStockAlerts(): Promise<StockAlerts> {
  const dto = await apiRequest<StockAlertsDto>("GET", "/inventory/alerts");
  return {
    nearExpiryDays: dto.near_expiry_days,
    lowStock: dto.low_stock.map((item) => ({
      productId: item.product_id,
      sku: item.sku,
      productName: item.product_name,
      unit: item.unit,
      availableQuantity: Number(item.available_quantity),
      minStock: Number(item.min_stock),
    })),
    nearExpiry: dto.near_expiry.map((lot) => ({
      lotId: lot.lot_id,
      lotCode: lot.lot_code,
      sku: lot.sku,
      productName: lot.product_name,
      unit: lot.unit,
      warehouseName: lot.warehouse_name,
      binCode: lot.bin_code,
      quantityOnHand: Number(lot.quantity_on_hand),
      reservedQuantity: Number(lot.reserved_quantity),
      expiryDate: lot.expiry_date,
      daysLeft: lot.days_left,
    })),
  };
}

export async function getInventoryFormOptions(): Promise<InventoryFormOptions> {
  const dto = await apiRequest<InventoryFormOptionsDto>("GET", "/inventory/form-options");
  return {
    products: dto.products.map((p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      unit: p.unit,
      productType: p.product_type,
    })),
    warehouses: dto.warehouses,
    bins: dto.bins.map((b) => ({ id: b.id, warehouseId: b.warehouse_id, code: b.code })),
    batches: dto.batches.map((b) => ({
      id: b.id,
      batchCode: b.batch_code,
      formulaName: b.formula_name,
      actualEndDate: b.actual_end_date,
    })),
  };
}

export async function listInventoryLots(): Promise<InventoryLot[]> {
  return (await apiRequest<InventoryLotDto[]>("GET", "/inventory/lots")).map(toLot);
}

export async function listStockMovements(): Promise<StockMovement[]> {
  return (await apiRequest<StockMovementDto[]>("GET", "/inventory/movements")).map(toMovement);
}

export async function receiveInventoryLot(input: ReceiveLotInput): Promise<InventoryLot> {
  return toLot(
    await apiRequest<InventoryLotDto>("POST", "/inventory/lots/receive", {
      product_id: input.productId,
      warehouse_id: input.warehouseId,
      bin_id: input.binId,
      production_batch_id: input.productionBatchId,
      lot_code: input.lotCode,
      quantity: input.quantity,
      received_date: input.receivedDate || null,
      mfg_date: input.mfgDate || null,
      expiry_date: input.expiryDate || null,
      supplier_name: input.supplierName,
      note: input.note,
      document_no: input.documentNo,
      unit_cost: input.unitCost,
    }),
  );
}

export async function updateInventoryLot(id: number, input: UpdateLotInput): Promise<InventoryLot> {
  return toLot(
    await apiRequest<InventoryLotDto>("PUT", `/inventory/lots/${id}`, {
      warehouse_id: input.warehouseId,
      bin_id: input.binId,
      quantity: input.quantity ?? null,
      mfg_date: input.mfgDate || null,
      expiry_date: input.expiryDate || null,
      supplier_name: input.supplierName,
      note: input.note,
      document_no: input.documentNo,
      unit_cost: input.unitCost,
    }),
  );
}

export async function deleteInventoryLot(id: number): Promise<void> {
  await apiRequest<void>("DELETE", `/inventory/lots/${id}`);
}

export async function issueInventoryFefo(input: FefoActionInput): Promise<FefoOperationDto> {
  return apiRequest<FefoOperationDto>("POST", "/inventory/issue-fefo", {
    product_id: input.productId,
    quantity: input.quantity,
    warehouse_id: input.warehouseId,
    note: input.note,
  });
}

export async function reserveInventoryFefo(input: FefoActionInput): Promise<FefoOperationDto> {
  return apiRequest<FefoOperationDto>("POST", "/inventory/reserve-fefo", {
    product_id: input.productId,
    quantity: input.quantity,
    warehouse_id: input.warehouseId,
    note: input.note,
  });
}

export async function releaseLotReservation(
  lotId: number,
  input: LotReservationInput,
): Promise<InventoryLot> {
  return toLot(
    await apiRequest<InventoryLotDto>("POST", `/inventory/lots/${lotId}/release-reservation`, {
      quantity: input.quantity,
      note: input.note,
    }),
  );
}

export async function consumeLotReserved(
  lotId: number,
  input: LotReservationInput,
): Promise<InventoryLot> {
  return toLot(
    await apiRequest<InventoryLotDto>("POST", `/inventory/lots/${lotId}/consume-reserved`, {
      quantity: input.quantity,
      note: input.note,
    }),
  );
}

export async function lotPackaging(lotId: number, method: "GET" | "POST" | "DELETE"): Promise<LotPackaging> {
  const dto = await apiRequest<LotPackagingDto>(method, `/inventory/lots/${lotId}/packaging`);
  return {
    issued: dto.issued,
    hasBom: dto.has_bom,
    items: dto.items.map((i) => ({
      sku: i.sku,
      productName: i.product_name,
      unit: i.unit,
      quantity: Number(i.quantity),
      available: i.available === null ? null : Number(i.available),
    })),
  };
}

function toCartons(dto: LotCartonsDto): LotCartons {
  return {
    batchCode: dto.batch_code,
    unit: dto.unit,
    initialQuantity: Number(dto.initial_quantity),
    cartons: dto.cartons.map((c) => ({ sscc: c.sscc, seq: c.seq, quantity: Number(c.quantity) })),
    testCodes: dto.test_codes,
    editable: dto.editable,
    syncConfigured: dto.sync_configured,
    syncedAt: dto.synced_at,
    syncError: dto.sync_error,
  };
}

export async function getLotCartons(lotId: number): Promise<LotCartons> {
  return toCartons(await apiRequest<LotCartonsDto>("GET", `/inventory/lots/${lotId}/cartons`));
}

export async function createLotCartons(lotId: number, unitsPerCarton: number): Promise<LotCartons> {
  return toCartons(
    await apiRequest<LotCartonsDto>("POST", `/inventory/lots/${lotId}/cartons`, {
      units_per_carton: unitsPerCarton,
    }),
  );
}

export async function deleteLotCartons(lotId: number): Promise<LotCartons> {
  return toCartons(await apiRequest<LotCartonsDto>("DELETE", `/inventory/lots/${lotId}/cartons`));
}

export async function syncLotCartons(lotId: number): Promise<LotCartons> {
  return toCartons(await apiRequest<LotCartonsDto>("POST", `/inventory/lots/${lotId}/cartons/sync`));
}

