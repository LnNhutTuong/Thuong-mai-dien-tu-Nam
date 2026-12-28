"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { createLotCartons, deleteLotCartons, getLotCartons, syncLotCartons } from "../service";
import type { LotCartons } from "../types";

export function useLotCartons(lotId: number) {
  const [data, setData] = useState<LotCartons | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getLotCartons(lotId)
      .then((next) => active && setData(next))
      .catch((e) => active && setError(errorMessage(e)));
    return () => {
      active = false;
    };
  }, [lotId]);

  const run = useCallback(async (action: () => Promise<LotCartons>, done: (next: LotCartons) => string) => {
    setSaving(true);
    setError(null);
    try {
      const next = await action();
      setData(next);
      // mã đã lưu nhưng Dự án 3 chưa nhận thì không báo "thành công" trọn vẹn
      if (next.syncError) notify.error("Dự án 3 chưa nhận được", next.syncError);
      else notify.success(done(next));
    } catch (e) {
      const msg = errorMessage(e);
      setError(msg);
      notify.error("Thao tác mã thùng thất bại", msg);
    } finally {
      setSaving(false);
    }
  }, []);

  return {
    data,
    error,
    saving,
    create: (unitsPerCarton: number) =>
      run(() => createLotCartons(lotId, unitsPerCarton), (next) => `Đã tạo ${next.cartons.length} mã thùng`),
    remove: () => run(() => deleteLotCartons(lotId), () => "Đã xóa mã thùng"),
    sync: () => run(() => syncLotCartons(lotId), () => "Đã gửi sang Dự án 3"),
  };
}
