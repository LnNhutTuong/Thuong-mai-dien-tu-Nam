import { apiRequest } from "@/shared/http";
import type {
  BatchAdvanceInput,
  BatchCreateInput,
  BatchDiscardInput,
  BatchDryingRunInput,
  BatchHarvestInput,
  BatchFormOptions,
  BatchFormOptionsDto,
  BatchUpdateInput,
  FormulaProduct,
  FormulaProductDto,
  ProductionBatch,
  ProductionBatchDto,
  SubstrateFormula,
  SubstrateFormulaDto,
  SubstrateFormulaInput,
} from "./types";

function toFormula(dto: SubstrateFormulaDto): SubstrateFormula {
  return {
    id: dto.id,
    name: dto.name,
    baseBagCount: dto.base_bag_count,
    items: dto.items.map((item) => ({
      id: item.id,
      productId: item.product_id,
      sku: item.sku,
      productName: item.product_name,
      unit: item.unit,
      quantity: Number(item.quantity),
      position: item.position,
    })),
  };
}

function formulaBody(input: SubstrateFormulaInput) {
  return {
    name: input.name,
    base_bag_count: input.baseBagCount,
    items: input.items.map((item) => ({ product_id: item.productId, quantity: item.quantity })),
  };
}

export async function listFormulaProducts(): Promise<FormulaProduct[]> {
  return (await apiRequest<FormulaProductDto[]>("GET", "/batches/formula-products")).map((product) => ({
    id: product.id,
    sku: product.sku,
    name: product.name,
    unit: product.unit,
    productType: product.product_type,
  }));
}

export async function listSubstrateFormulas(): Promise<SubstrateFormula[]> {
  return (await apiRequest<SubstrateFormulaDto[]>("GET", "/batches/formulas")).map(toFormula);
}

export async function createSubstrateFormula(input: SubstrateFormulaInput): Promise<SubstrateFormula> {
  return toFormula(await apiRequest<SubstrateFormulaDto>("POST", "/batches/formulas", formulaBody(input)));
}

export async function updateSubstrateFormula(
  id: number,
  input: SubstrateFormulaInput,
): Promise<SubstrateFormula> {
  return toFormula(await apiRequest<SubstrateFormulaDto>("PUT", `/batches/formulas/${id}`, formulaBody(input)));
}

export async function deleteSubstrateFormula(id: number): Promise<void> {
  await apiRequest<void>("DELETE", `/batches/formulas/${id}`);
}

function toBatch(dto: ProductionBatchDto): ProductionBatch {
  return {
    id: dto.id,
    batchCode: dto.batch_code,
    formulaId: dto.formula_id,
    formulaName: dto.formula_name,
    strainSource: dto.strain_source,
    bagCount: dto.bag_count,
    rejectedBagCount: dto.rejected_bag_count,
    activeBagCount: dto.active_bag_count,
    lossRatePercent: Number(dto.loss_rate_percent),
    lossWarning: dto.loss_warning,
    status: dto.status,
    statusLabel: dto.status_label,
    warehouseId: dto.warehouse_id,
    warehouseName: dto.warehouse_name,
    binId: dto.bin_id,
    binCode: dto.bin_code,
    assigneeId: dto.assignee_id,
    assigneeName: dto.assignee_name,
    startDate: dto.start_date,
    expectedEndDate: dto.expected_end_date,
    actualEndDate: dto.actual_end_date,
    freshYieldKg: dto.fresh_yield_kg !== null ? Number(dto.fresh_yield_kg) : null,
    dryYieldKg: dto.dry_yield_kg !== null ? Number(dto.dry_yield_kg) : null,
    note: dto.note,
    materialsIssued: Boolean(dto.materials_issued),
    createdById: dto.created_by_id,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
    items: dto.items.map((item) => ({
      id: item.id,
      productId: item.product_id,
      sku: item.sku,
      productName: item.product_name,
      unit: item.unit,
      baseQuantity: Number(item.base_quantity),
      requiredQuantity: Number(item.required_quantity),
      position: item.position,
    })),
    stageLogs: dto.stage_logs.map((log) => ({
      id: log.id,
      fromStatus: log.from_status,
      toStatus: log.to_status,
      changedById: log.changed_by_id,
      changedByName: log.changed_by_name,
      changedAt: log.changed_at,
      rejectedBags: log.rejected_bags,
      note: log.note,
    })),
    discards: dto.discards.map((d) => ({
      id: d.id,
      quantity: d.quantity,
      contaminant: d.contaminant,
      contaminantLabel: d.contaminant_label,
      shelfRow: d.shelf_row,
      note: d.note,
      createdByName: d.created_by_name,
      createdAt: d.created_at,
    })),
    harvests: dto.harvests.map((h) => ({
      id: h.id,
      harvestDate: h.harvest_date,
      freshKg: Number(h.fresh_kg),
      note: h.note,
      dryingRunId: h.drying_run_id,
      createdByName: h.created_by_name,
    })),
    dryingRuns: dto.drying_runs.map((r) => ({
      id: r.id,
      startedDate: r.started_date,
      durationHours: Number(r.duration_hours),
      temperatureC: Number(r.temperature_c),
      finalMoisturePercent: Number(r.final_moisture_percent),
      freshKg: Number(r.fresh_kg),
      dryKg: Number(r.dry_kg),
      freshToDryRatio: Number(r.fresh_to_dry_ratio),
      temperatureOk: r.temperature_ok,
      moistureOk: r.moisture_ok,
      note: r.note,
      createdByName: r.created_by_name,
    })),
  };
}

export async function getBatchFormOptions(): Promise<BatchFormOptions> {
  const dto = await apiRequest<BatchFormOptionsDto>("GET", "/batches/form-options");
  return {
    warehouses: dto.warehouses,
    bins: dto.bins.map((b) => ({ id: b.id, warehouseId: b.warehouse_id, code: b.code })),
    assignees: dto.assignees.map((a) => ({ id: a.id, fullName: a.full_name, email: a.email })),
  };
}

export async function listBatches(): Promise<ProductionBatch[]> {
  return (await apiRequest<ProductionBatchDto[]>("GET", "/batches")).map(toBatch);
}

export async function createBatch(input: BatchCreateInput): Promise<ProductionBatch> {
  return toBatch(
    await apiRequest<ProductionBatchDto>("POST", "/batches", {
      formula_id: input.formulaId,
      strain_source: input.strainSource,
      bag_count: input.bagCount,
      warehouse_id: input.warehouseId,
      bin_id: input.binId,
      assignee_id: input.assigneeId,
      start_date: input.startDate || null,
      expected_end_date: input.expectedEndDate || null,
      note: input.note,
    }),
  );
}

export async function updateBatch(id: number, input: BatchUpdateInput): Promise<ProductionBatch> {
  return toBatch(
    await apiRequest<ProductionBatchDto>("PUT", `/batches/${id}`, {
      strain_source: input.strainSource,
      warehouse_id: input.warehouseId,
      bin_id: input.binId,
      assignee_id: input.assigneeId,
      expected_end_date: input.expectedEndDate || null,
      actual_end_date: input.actualEndDate || null,
      note: input.note,
    }),
  );
}

export async function advanceBatchStage(id: number, input: BatchAdvanceInput): Promise<ProductionBatch> {
  return toBatch(
    await apiRequest<ProductionBatchDto>("POST", `/batches/${id}/advance`, {
      to_status: input.toStatus,
      rejected_bags: input.rejectedBags,
      actual_end_date: input.actualEndDate || null,
      note: input.note,
    }),
  );
}

export async function recordBatchHarvest(batchId: number, input: BatchHarvestInput): Promise<void> {
  await apiRequest<unknown>("POST", `/batches/${batchId}/harvests`, {
    harvest_date: input.harvestDate,
    fresh_kg: input.freshKg,
    note: input.note,
  });
}

export async function deleteBatchHarvest(harvestId: number): Promise<void> {
  await apiRequest<unknown>("DELETE", `/batches/harvests/${harvestId}`);
}

export async function recordBatchDryingRun(batchId: number, input: BatchDryingRunInput): Promise<void> {
  await apiRequest<unknown>("POST", `/batches/${batchId}/drying-runs`, {
    harvest_ids: input.harvestIds,
    started_date: input.startedDate,
    duration_hours: input.durationHours,
    temperature_c: input.temperatureC,
    final_moisture_percent: input.finalMoisturePercent,
    dry_kg: input.dryKg,
    note: input.note,
  });
}

export async function deleteBatchDryingRun(runId: number): Promise<void> {
  await apiRequest<unknown>("DELETE", `/batches/drying-runs/${runId}`);
}

export async function revertStageRejection(logId: number): Promise<void> {
  await apiRequest<unknown>("DELETE", `/batches/stage-logs/${logId}/rejected-bags`);
}

export async function deleteBatch(id: number): Promise<void> {
  await apiRequest<void>("DELETE", `/batches/${id}`);
}

export async function issueBatchMaterialsFefo(batchId: number): Promise<void> {
  await apiRequest<unknown>("POST", `/inventory/issue-batch/${batchId}`, {});
}

export async function recordBatchDiscard(batchId: number, input: BatchDiscardInput): Promise<ProductionBatch> {
  return toBatch(
    await apiRequest<ProductionBatchDto>("POST", `/batches/${batchId}/discards`, {
      quantity: input.quantity,
      contaminant: input.contaminant,
      shelf_row: input.shelfRow,
      note: input.note,
      photo_base64: input.photoBase64,
    }),
  );
}

export async function deleteBatchDiscard(discardId: number): Promise<void> {
  await apiRequest<unknown>("DELETE", `/batches/discards/${discardId}`);
}

/** Ảnh cần token nên không gắn thẳng URL vào thẻ img được; trả về data URL. */
export async function getBatchDiscardPhoto(discardId: number): Promise<string> {
  const dto = await apiRequest<{ content_type: string; photo_base64: string }>(
    "GET",
    `/batches/discards/${discardId}/photo`,
  );
  return `data:${dto.content_type};base64,${dto.photo_base64}`;
}
