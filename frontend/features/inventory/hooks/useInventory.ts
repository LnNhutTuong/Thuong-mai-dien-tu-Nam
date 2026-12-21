"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import {
  deleteInventoryLot,
  getInventoryFormOptions,
  listInventoryLots,
  listStockMovements,
  receiveInventoryLot,
  updateInventoryLot,
} from "../service";
import type {
  ActionResult,
  InventoryFormOptions,
  InventoryLot,
  ReceiveLotInput,
  StockMovement,
  UpdateLotInput,
} from "../types";

const EMPTY_OPTIONS: InventoryFormOptions = {
  products: [],
  warehouses: [],
  bins: [],
  batches: [],
};

export function useInventory() {
  const [lots, setLots] = useState<InventoryLot[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [options, setOptions] = useState<InventoryFormOptions>(EMPTY_OPTIONS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextLots, nextMovements, nextOptions] = await Promise.all([
        listInventoryLots(),
        listStockMovements(),
        getInventoryFormOptions(),
      ]);
      setLots(nextLots);
      setMovements(nextMovements);
      setOptions(nextOptions);
    } catch (e) {
      const msg = errorMessage(e);
      setError(msg);
      notify.error("Tải dữ liệu tồn kho thất bại", msg);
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
    lots,
    movements,
    options,
    loading,
    error,
    reload,
    receive: (input: ReceiveLotInput) =>
      run(() => receiveInventoryLot(input), {
        success: "Nhập kho theo lô thành công",
        error: "Nhập kho thất bại",
      }),
    update: (id: number, input: UpdateLotInput) =>
      run(() => updateInventoryLot(id, input), {
        success: "Cập nhật lô kho thành công",
        error: "Cập nhật lô kho thất bại",
      }),
    remove: (id: number) =>
      run(() => deleteInventoryLot(id), {
        success: "Xóa lô kho thành công",
        error: "Xóa lô kho thất bại",
      }),
  };
}
