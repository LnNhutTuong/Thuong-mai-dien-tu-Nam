"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { lotPackaging } from "../service";
import type { LotPackaging } from "../types";

export function useLotPackaging(lotId: number, onChanged: () => Promise<void>) {
  const [data, setData] = useState<LotPackaging | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    lotPackaging(lotId, "GET")
      .then((next) => active && setData(next))
      .catch((e) => active && setError(errorMessage(e)));
    return () => {
      active = false;
    };
  }, [lotId]);

  const run = useCallback(
    async (method: "POST" | "DELETE") => {
      setSaving(true);
      setError(null);
      try {
        setData(await lotPackaging(lotId, method));
        notify.success(method === "POST" ? "Đã xuất bao bì" : "Đã hoàn lại bao bì vào kho");
        await onChanged();
      } catch (e) {
        const msg = errorMessage(e);
        setError(msg);
        notify.error("Thao tác bao bì thất bại", msg);
      } finally {
        setSaving(false);
      }
    },
    [lotId, onChanged],
  );

  return { data, error, saving, issue: () => run("POST"), giveBack: () => run("DELETE") };
}
