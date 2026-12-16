"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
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

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setWarehouses(await service.listWarehouses());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Chạy thao tác ghi, thành công thì nạp lại danh sách
  const run = useCallback(
    async (action: () => Promise<unknown>): Promise<ActionResult> => {
      try {
        await action();
        await reload();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: errorMessage(err) };
      }
    },
    [reload],
  );

  return {
    warehouses, loading, error, reload,
    create: (input) => run(() => service.createWarehouse(input)),
    update: (id, input) => run(() => service.updateWarehouse(id, input)),
    remove: (id) => run(() => service.deleteWarehouse(id)),
  };
}
