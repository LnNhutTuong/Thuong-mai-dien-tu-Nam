"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { useAutoRefresh } from "@/shared/useAutoRefresh";
import * as service from "../service";
import type { ActionResult, Warehouse, WarehouseInput } from "../types";

export interface UseWarehouses {
  warehouses: Warehouse[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  create: (input: WarehouseInput) => Promise<ActionResult>;
  update: (id: number, input: WarehouseInput) => Promise<ActionResult>;
  remove: (id: number) => Promise<ActionResult>;
}

export function useWarehouses(): UseWarehouses {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const discard = useAutoRefresh(
    service.listWarehouses,
    (next) => {
      setWarehouses(next);
      setError(null);
    },
  );

  const reload = useCallback(async () => {
    discard();
    setLoading(true);
    setError(null);
    try {
      setWarehouses(await service.listWarehouses());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [discard]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Chạy thao tác ghi, thành công thì nạp lại danh sách và hiện toast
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
      } catch (err) {
        const msg = errorMessage(err);
        notify.error(messages.error, msg);
        return { ok: false, error: msg };
      }
    },
    [reload],
  );

  return {
    warehouses, loading, error, reload,
    create: (input) =>
      run(() => service.createWarehouse(input), {
        success: "Thêm kho thành công",
        error: "Thêm kho thất bại",
      }),
    update: (id, input) =>
      run(() => service.updateWarehouse(id, input), {
        success: "Sửa kho thành công",
        error: "Sửa kho thất bại",
      }),
    remove: (id) =>
      run(() => service.deleteWarehouse(id), {
        success: "Xóa kho thành công",
        error: "Xóa kho thất bại",
      }),
  };
}
