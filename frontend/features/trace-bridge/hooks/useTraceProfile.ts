"use client";

import { useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { getTraceProfile } from "../service";
import type { TraceProfile } from "../types";

export function useTraceProfile(batchId: number) {
  const [profile, setProfile] = useState<TraceProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getTraceProfile(batchId)
      .then((result) => alive && setProfile(result))
      .catch((e) => {
        if (!alive) return;
        const message = errorMessage(e);
        setError(message);
        notify.error("Không tải được hồ sơ lô", message);
      });
    return () => {
      alive = false;
    };
  }, [batchId]);

  async function copyJson() {
    if (!profile) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(profile.data, null, 2));
      notify.success("Đã sao chép dữ liệu gửi đi");
    } catch {
      // trình duyệt chỉ cho sao chép trên localhost hoặc https
      notify.error("Không sao chép được", "Hãy bôi đen phần dữ liệu rồi sao chép tay");
    }
  }

  return { profile, error, copyJson };
}
