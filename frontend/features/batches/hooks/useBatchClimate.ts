"use client";

import { useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { getBatchClimate, resendBatchClimate } from "../climateService";
import type { BatchClimate } from "../climateTypes";

/** `stage` đổi (vừa chuyển chặng) thì nạp lại nhật ký */
export function useBatchClimate(batchId: number, stage: string) {
  const [climate, setClimate] = useState<BatchClimate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    getBatchClimate(batchId)
      .then((data) => {
        if (!alive) return;
        setClimate(data);
        setError(null);
      })
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [batchId, stage, version]);

  async function resend() {
    setSending(true);
    try {
      const data = await resendBatchClimate(batchId);
      setClimate(data);
      const last = data.syncs[0];
      if (last?.status === "failed") notify.error("Chưa gửi được ngưỡng", last.error ?? undefined);
      else if (last?.status === "simulated") notify.success("Đã gửi giả lập ngưỡng của chặng hiện tại");
      else notify.success("Đã gửi ngưỡng xuống ThingsBoard");
    } catch (e) {
      notify.error("Không gửi được ngưỡng", errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  /** Nạp lại sau khi sửa ngưỡng ngay trong chi tiết lô */
  const reload = () => setVersion((v) => v + 1);

  return { climate, error, sending, resend, reload };
}
