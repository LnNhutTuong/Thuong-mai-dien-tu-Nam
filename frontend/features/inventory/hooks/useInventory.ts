"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { REFRESH_MS, useAutoRefresh } from "@/shared/useAutoRefresh";
import {
  consumeLotReserved,
  deleteInventoryLot,
  getInventoryFormOptions,
  getStockAlerts,
  issueInventoryFefo,
  listInventoryLots,
  listStockMovements,
  receiveInventoryLot,
  releaseLotReservation,
  reserveInventoryFefo,
  updateInventoryLot,
} from "../service";
import type {
  ActionResult,
  FefoActionInput,
  InventoryFormOptions,
  InventoryLot,
  LotReservationInput,
  ReceiveLotInput,
  StockAlerts,
  StockMovement,
  UpdateLotInput,
} from "../types";

const EMPTY_OPTIONS: InventoryFormOptions = {
  products: [],
  warehouses: [],
  bins: [],
  batches: [],
};

const EMPTY_ALERTS: StockAlerts = { nearExpiryDays: 60, lowStock: [], nearExpiry: [] };

export function useInventory() {
  const [lots, setLots] = useState<InventoryLot[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [options, setOptions] = useState<InventoryFormOptions>(EMPTY_OPTIONS);
  const [alerts, setAlerts] = useState<StockAlerts>(EMPTY_ALERTS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const discard = useAutoRefresh(
    () =>
      Promise.all([listInventoryLots(), listStockMovements(), getInventoryFormOptions(), getStockAlerts()]),
    ([nextLots, nextMovements, nextOptions, nextAlerts]) => {
      setAlerts(nextAlerts);
      setLots(nextLots);
      setMovements(nextMovements);
      setOptions(nextOptions);
      setError(null);
    },
    { everyMs: REFRESH_MS.shared },
  );

  const reload = useCallback(async () => {
    discard();
    setLoading(true);
    setError(null);
    try {
      const [nextLots, nextMovements, nextOptions, nextAlerts] = await Promise.all([
        listInventoryLots(),
        listStockMovements(),
        getInventoryFormOptions(),
        getStockAlerts(),
      ]);
      setAlerts(nextAlerts);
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
    lots,
    movements,
    options,
    alerts,
    loading,
    error,
    reload,
    receive: (input: ReceiveLotInput, onCreated: (lot: InventoryLot) => void) =>
      run(async () => onCreated(await receiveInventoryLot(input)), {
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
    issueFefo: (input: FefoActionInput) =>
      run(() => issueInventoryFefo(input), {
        success: "Xuất kho FEFO thành công",
        error: "Xuất kho FEFO thất bại",
      }),
    reserveFefo: (input: FefoActionInput) =>
      run(() => reserveInventoryFefo(input), {
        success: "Giữ chỗ tồn kho (FEFO) thành công",
        error: "Giữ chỗ tồn kho thất bại",
      }),
    releaseReservation: (lotId: number, input: LotReservationInput) =>
      run(() => releaseLotReservation(lotId, input), {
        success: "Hủy giữ chỗ thành công",
        error: "Hủy giữ chỗ thất bại",
      }),
    consumeReserved: (lotId: number, input: LotReservationInput) =>
      run(() => consumeLotReserved(lotId, input), {
        success: "Xuất kho từ phần giữ chỗ thành công",
        error: "Xuất từ giữ chỗ thất bại",
      }),
  };
}
