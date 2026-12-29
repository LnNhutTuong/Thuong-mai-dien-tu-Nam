"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { REFRESH_MS, useAutoRefresh } from "@/shared/useAutoRefresh";
import { getShipScan, scanShipCode } from "../service";
import type { ShipScan } from "../types";

/** Trạng thái quét mã của một đơn đang chờ xuất kho; `enabled` = false thì không gọi gì. */
export function useShipScan(orderId: number, enabled: boolean) {
  const [data, setData] = useState<ShipScan | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Nạp nhịp nhanh: người khác quét ở máy trong kho thì màn này thấy ngay
  const discard = useAutoRefresh(
    () => getShipScan(orderId),
    (next) => {
      setData(next);
      setError(null);
    },
    { everyMs: REFRESH_MS.live, enabled },
  );

  const reload = useCallback(async () => {
    discard();
    setError(null);
    try {
      setData(await getShipScan(orderId));
    } catch (e) {
      const message = errorMessage(e);
      setError(message);
      notify.error("Không tải được trạng thái quét mã", message);
    }
  }, [discard, orderId]);

  useEffect(() => {
    if (enabled) void reload();
  }, [enabled, reload]);

  /** Trả về null nếu mã đúng lô, ngược lại trả câu lỗi để hiện ngay dưới ô quét. */
  async function scan(code: string): Promise<string | null> {
    discard();
    try {
      const next = await scanShipCode(orderId, code);
      discard();
      setData(next);
      notify.success("Đúng lô, đã ghi nhận mã");
      return null;
    } catch (e) {
      const message = errorMessage(e);
      notify.error("Mã quét không được chấp nhận", message);
      return message;
    }
  }

  return { data, error, reload, scan };
}
