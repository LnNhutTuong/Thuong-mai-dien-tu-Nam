"use client";

import { useCallback, useEffect, useState } from "react";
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

  const reload = useCallback(async () => {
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
      setError(e instanceof Error ? e.message : "Không tải được danh sách công thức");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const create = useCallback(async (input: SubstrateFormulaInput): Promise<ActionResult> => {
    try {
      await createSubstrateFormula(input);
      await reload();
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Không tạo được công thức" };
    }
  }, [reload]);

  const update = useCallback(async (id: number, input: SubstrateFormulaInput): Promise<ActionResult> => {
    try {
      await updateSubstrateFormula(id, input);
      await reload();
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Không cập nhật được công thức" };
    }
  }, [reload]);

  const remove = useCallback(async (id: number): Promise<ActionResult> => {
    try {
      await deleteSubstrateFormula(id);
      await reload();
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Không xóa được công thức" };
    }
  }, [reload]);

  return { formulas, products, loading, error, reload, create, update, remove };
}
