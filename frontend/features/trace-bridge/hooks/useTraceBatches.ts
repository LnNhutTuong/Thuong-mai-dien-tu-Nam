"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { REFRESH_MS, useAutoRefresh } from "@/shared/useAutoRefresh";
import { getTraceBatches, sendTraceBatch, simulateNbcStatus } from "../service";
import type { NbcStatus, TraceList } from "../types";

export function useTraceBatches() {
  const [list, setList] = useState<TraceList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [busyId, setBusyId] = useState<number | null>(null);

  // Dự án 3 báo trạng thái về bất cứ lúc nào nên phải nạp ngầm
  const apply = useCallback((result: TraceList) => {
    setList(result);
    setError(null);
  }, []);
  const discard = useAutoRefresh(getTraceBatches, apply, { everyMs: REFRESH_MS.shared });

  useEffect(() => {
    let alive = true;
    discard();
    getTraceBatches()
      .then((result) => alive && apply(result))
      .catch((e) => {
        if (!alive) return;
        const message = errorMessage(e);
        setError(message);
        notify.error("Không tải được danh sách lô", message);
      });
    return () => {
      alive = false;
    };
  }, [version, discard, apply]);

  async function run(batchId: number, action: () => Promise<void>, failTitle: string) {
    setBusyId(batchId);
    try {
      await action();
    } catch (e) {
      notify.error(failTitle, errorMessage(e));
    } finally {
      setBusyId(null);
      discard();
      setVersion((v) => v + 1);
    }
  }

  return {
    list,
    error,
    busyId,
    send: (batchId: number) =>
      run(batchId, async () => {
        const batch = await sendTraceBatch(batchId);
        if (batch.error) notify.error(`Chưa gửi được ${batch.batchCode}`, batch.error);
        else if (batch.simulated) notify.success(`Đã gửi giả lập ${batch.batchCode}, xem ở thẻ Đã gửi`);
        else notify.success(`Đã gửi ${batch.batchCode} sang Dự án 3`);
      }, "Không gửi được hồ sơ"),
    simulate: (batchId: number, status: NbcStatus) =>
      run(batchId, async () => {
        const batch = await simulateNbcStatus(batchId, status);
        notify.success(`Đã giả lập phản hồi cho ${batch.batchCode}`);
      }, "Không giả lập được"),
  };
}
