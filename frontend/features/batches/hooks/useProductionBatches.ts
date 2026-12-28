"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import {
  advanceBatchStage,
  createBatch,
  deleteBatch,
  deleteBatchDiscard,
  getBatchDiscardPhoto,
  recordBatchDiscard,
  getBatchFormOptions,
  issueBatchMaterialsFefo,
  listBatches,
  listSubstrateFormulas,
  updateBatch,
} from "../service";
import type {
  ActionResult,
  BatchAdvanceInput,
  BatchCreateInput,
  BatchDiscardInput,
  BatchFormOptions,
  BatchUpdateInput,
  ProductionBatch,
  SubstrateFormula,
} from "../types";

const EMPTY_OPTIONS: BatchFormOptions = { warehouses: [], bins: [], assignees: [] };

export function useProductionBatches() {
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [formulas, setFormulas] = useState<SubstrateFormula[]>([]);
  const [options, setOptions] = useState<BatchFormOptions>(EMPTY_OPTIONS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextBatches, nextFormulas, nextOptions] = await Promise.all([
        listBatches(),
        listSubstrateFormulas(),
        getBatchFormOptions(),
      ]);
      setBatches(nextBatches);
      setFormulas(nextFormulas);
      setOptions(nextOptions);
    } catch (e) {
      const msg = errorMessage(e);
      setError(msg);
      notify.error("Tải danh sách lô sản xuất thất bại", msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const run = useCallback(
    async (
      action: () => Promise<unknown>,
      messages: { success: string; error: string },
    ): Promise<ActionResult> => {
      try {
        await action();
        await reload();
        notify.success(messages.success);
        return { ok: true };
      } catch (e) {
        const msg = errorMessage(e);
        notify.error(messages.error, msg);
        return { ok: false, error: msg };
      }
    },
    [reload],
  );

  return {
    batches,
    formulas,
    options,
    loading,
    error,
    reload,
    create: (input: BatchCreateInput) =>
      run(() => createBatch(input), {
        success: "Tạo lô sản xuất thành công",
        error: "Tạo lô sản xuất thất bại",
      }),
    update: (id: number, input: BatchUpdateInput) =>
      run(() => updateBatch(id, input), {
        success: "Cập nhật thông tin lô thành công",
        error: "Cập nhật thông tin lô thất bại",
      }),
    advance: (id: number, input: BatchAdvanceInput) =>
      run(() => advanceBatchStage(id, input), {
        success: "Chuyển chặng sản xuất thành công",
        error: "Chuyển chặng sản xuất thất bại",
      }),
    addDiscard: (id: number, input: BatchDiscardInput) =>
      run(() => recordBatchDiscard(id, input), {
        success: "Đã ghi phiếu hủy bịch nhiễm",
        error: "Ghi phiếu hủy thất bại",
      }),
    removeDiscard: (discardId: number) =>
      run(() => deleteBatchDiscard(discardId), {
        success: "Đã xóa phiếu hủy và trả lại số bịch",
        error: "Xóa phiếu hủy thất bại",
      }),
    loadDiscardPhoto: getBatchDiscardPhoto,
    remove: (id: number) =>
      run(() => deleteBatch(id), {
        success: "Xóa lô sản xuất thành công",
        error: "Xóa lô sản xuất thất bại",
      }),
    issueMaterials: (id: number) =>
      run(() => issueBatchMaterialsFefo(id), {
        success: "Đã xuất kho nguyên liệu BOM (FEFO) cho lô",
        error: "Xuất kho nguyên liệu BOM thất bại",
      }),
  };
}
