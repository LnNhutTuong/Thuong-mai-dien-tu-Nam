"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { useAutoRefresh } from "@/shared/useAutoRefresh";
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

  const discard = useAutoRefresh(
    () => service.listBins(warehouseId),
    (next) => {
      setBins(next);
      setError(null);
    },
  );

  const reload = useCallback(async () => {
    discard();
    setLoading(true);
    setError(null);
    try {
      setBins(await service.listBins(warehouseId));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [warehouseId, discard]);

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
        onChanged();
        notify.success(messages.success);
        return { ok: true };
      } catch (err) {
        const msg = errorMessage(err);
        notify.error(messages.error, msg);
        return { ok: false, error: msg };
      }
    },
    [reload, onChanged],
  );

  return {
    bins, loading, error,
    create: (input) =>
      run(() => service.createBin(warehouseId, input), {
        success: "Thêm vị trí kệ thành công",
        error: "Thêm vị trí kệ thất bại",
      }),
    update: (binId, input) =>
      run(() => service.updateBin(warehouseId, binId, input), {
        success: "Sửa vị trí kệ thành công",
        error: "Sửa vị trí kệ thất bại",
      }),
    remove: (binId) =>
      run(() => service.deleteBin(warehouseId, binId), {
        success: "Xóa vị trí kệ thành công",
        error: "Xóa vị trí kệ thất bại",
      }),
  };
}
