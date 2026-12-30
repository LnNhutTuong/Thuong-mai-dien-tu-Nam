"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { useAutoRefresh } from "@/shared/useAutoRefresh";
import * as service from "../service";
import type { ActionResult, PackagingBom, PackagingBomInput } from "../types";

export interface UsePackagingBoms {
  boms: PackagingBom[];
  loading: boolean;
  error: string | null;
  create: (input: PackagingBomInput) => Promise<ActionResult>;
  update: (id: number, input: PackagingBomInput) => Promise<ActionResult>;
  remove: (id: number) => Promise<ActionResult>;
}

export function usePackagingBoms(): UsePackagingBoms {
  const [boms, setBoms] = useState<PackagingBom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const discard = useAutoRefresh(
    service.listPackagingBoms,
    (next) => {
      setBoms(next);
      setError(null);
    },
  );

  const reload = useCallback(async () => {
    discard();
    setError(null);
    try {
      setBoms(await service.listPackagingBoms());
    } catch (err) {
      const msg = errorMessage(err);
      setError(msg);
      notify.error("Tải BOM đóng gói thất bại", msg);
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
      } catch (err) {
        const msg = errorMessage(err);
        notify.error(messages.error, msg);
        return { ok: false, error: msg };
      }
    },
    [reload],
  );

  return {
    boms,
    loading,
    error,
    create: (input) =>
      run(() => service.createPackagingBom(input), { success: "Thêm BOM đóng gói thành công", error: "Thêm BOM thất bại" }),
    update: (id, input) =>
      run(() => service.updatePackagingBom(id, input), { success: "Sửa BOM đóng gói thành công", error: "Sửa BOM thất bại" }),
    remove: (id) =>
      run(() => service.deletePackagingBom(id), { success: "Xóa BOM đóng gói thành công", error: "Xóa BOM thất bại" }),
  };
}
