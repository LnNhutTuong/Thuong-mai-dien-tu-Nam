"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import * as service from "../service";
import type { ActionResult, Bin, BinInput } from "../types";

export interface UseBins {
  bins: Bin[];
  loading: boolean;
  error: string | null;
  create: (input: BinInput) => Promise<ActionResult>;
  update: (binId: number, input: BinInput) => Promise<ActionResult>;
  remove: (binId: number) => Promise<ActionResult>;
}

/** Danh sách kệ của một kho. onChanged được gọi sau khi thêm/xóa để trang cha cập nhật số lượng kệ. */
export function useBins(warehouseId: number, onChanged: () => void): UseBins {
  const [bins, setBins] = useState<Bin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setBins(await service.listBins(warehouseId));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [warehouseId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const run = useCallback(
    async (action: () => Promise<unknown>): Promise<ActionResult> => {
      try {
        await action();
        await reload();
        onChanged();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: errorMessage(err) };
      }
    },
    [reload, onChanged],
  );

  return {
    bins, loading, error,
    create: (input) => run(() => service.createBin(warehouseId, input)),
    update: (binId, input) => run(() => service.updateBin(warehouseId, binId, input)),
    remove: (binId) => run(() => service.deleteBin(warehouseId, binId)),
  };
}
