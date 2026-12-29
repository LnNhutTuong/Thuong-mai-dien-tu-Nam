"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { useAutoRefresh } from "@/shared/useAutoRefresh";
import {
  createSubstrateFormula,
  deleteSubstrateFormula,
  listFormulaProducts,
  listSubstrateFormulas,
  updateSubstrateFormula,
} from "../service";
import type { ActionResult, FormulaProduct, SubstrateFormula, SubstrateFormulaInput } from "../types";

export function useSubstrateFormulas() {
  const [formulas, setFormulas] = useState<SubstrateFormula[]>([]);
  const [products, setProducts] = useState<FormulaProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const discard = useAutoRefresh(
    () => Promise.all([listSubstrateFormulas(), listFormulaProducts()]),
    ([nextFormulas, nextProducts]) => {
      setFormulas(nextFormulas);
      setProducts(nextProducts);
      setError(null);
    },
  );

  const reload = useCallback(async () => {
    discard();
    setLoading(true);
    setError(null);
    try {
      const [nextFormulas, nextProducts] = await Promise.all([
        listSubstrateFormulas(),
        listFormulaProducts(),
      ]);
      setFormulas(nextFormulas);
      setProducts(nextProducts);
    } catch (e) {
      const msg = errorMessage(e);
      setError(msg);
      notify.error("Tải danh sách công thức phôi thất bại", msg);
    } finally {
      setLoading(false);
    }
  }, [discard]);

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
    formulas,
    products,
    loading,
    error,
    create: (input: SubstrateFormulaInput) =>
      run(() => createSubstrateFormula(input), {
        success: "Tạo công thức phôi thành công",
        error: "Tạo công thức phôi thất bại",
      }),
    update: (id: number, input: SubstrateFormulaInput) =>
      run(() => updateSubstrateFormula(id, input), {
        success: "Cập nhật công thức phôi thành công",
        error: "Cập nhật công thức phôi thất bại",
      }),
    remove: (id: number) =>
      run(() => deleteSubstrateFormula(id), {
        success: "Xóa công thức phôi thành công",
        error: "Xóa công thức phôi thất bại",
      }),
  };
}
