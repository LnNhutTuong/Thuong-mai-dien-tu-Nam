"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { REFRESH_MS, useAutoRefresh } from "@/shared/useAutoRefresh";
import { createIssueNote, getIssueNote } from "../service";
import type { IssueNote } from "../types";

/**
 * Phiếu xuất kho của một đơn. `enabled` = false thì không gọi gì;
 * `live` = đơn còn chờ xuất, cần thấy ngay khi người khác lập phiếu ở máy trong kho.
 */
export function useIssueNote(orderId: number, { enabled, live }: { enabled: boolean; live: boolean }) {
  const [data, setData] = useState<IssueNote | null>(null);
  const [error, setError] = useState<string | null>(null);

  const discard = useAutoRefresh(
    () => getIssueNote(orderId),
    (next) => {
      setData(next);
      setError(null);
    },
    { everyMs: REFRESH_MS.live, enabled: enabled && live },
  );

  const reload = useCallback(async () => {
    discard();
    setError(null);
    try {
      setData(await getIssueNote(orderId));
    } catch (e) {
      const message = errorMessage(e);
      setError(message);
      notify.error("Không tải được phiếu xuất kho", message);
    }
  }, [discard, orderId]);

  useEffect(() => {
    if (enabled) void reload();
  }, [enabled, reload]);

  async function create() {
    discard();
    try {
      const next = await createIssueNote(orderId);
      discard();
      setData(next);
      notify.success(`Đã lập phiếu xuất kho ${next.noteNo}`);
    } catch (e) {
      notify.error("Không lập được phiếu xuất kho", errorMessage(e));
    }
  }

  return { data, error, reload, create };
}
