"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "@/shared/http";

/** Nhịp tự nạp lại cho màn hình cần thấy lượt chấm công từ máy khác. */
export const LIVE_REFRESH_MS = 3000;

/**
 * Nạp dữ liệu, nạp lại khi `key` đổi hoặc gọi reload(). Bỏ kết quả cũ nếu về trễ.
 * Có `refreshMs` thì tự nạp lại theo nhịp đó khi tab đang hiện.
 */
export function useLoad<T>(load: () => Promise<T>, key: string, refreshMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const pending = useRef(false);

  useEffect(() => {
    let active = true;
    pending.current = true;
    setLoading(true);
    load()
      .then((result) => {
        if (!active) return;
        setData(result);
        setError(null);
      })
      .catch((e) => active && setError(errorMessage(e)))
      .finally(() => {
        if (!active) return;
        pending.current = false;
        setLoading(false);
      });
    return () => {
      active = false;
    };
    // load thay đổi mỗi lần render, chỉ nạp lại theo key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version]);

  useEffect(() => {
    if (!refreshMs) return;
    const refresh = () => {
      // Lượt trước chưa về thì chờ, kẻo mạng chậm là lượt nào cũng bị bỏ
      if (!pending.current && document.visibilityState === "visible") setVersion((v) => v + 1);
    };
    const timer = window.setInterval(refresh, refreshMs);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refreshMs]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data, loading, error, reload, setData };
}
