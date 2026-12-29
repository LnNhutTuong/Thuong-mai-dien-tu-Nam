"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { useAutoRefresh } from "@/shared/useAutoRefresh";

/**
 * Nạp dữ liệu, nạp lại khi `key` đổi hoặc gọi reload(). Bỏ kết quả cũ nếu về trễ.
 * Có `refreshMs` thì tự nạp ngầm theo nhịp đó.
 */
export function useLoad<T>(load: () => Promise<T>, key: string, refreshMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const discard = useAutoRefresh(
    load,
    (result) => {
      setData(result);
      setError(null);
    },
    { everyMs: refreshMs, enabled: refreshMs !== undefined },
  );

  useEffect(() => {
    let active = true;
    discard();
    setLoading(true);
    load()
      .then((result) => {
        if (!active) return;
        setData(result);
        setError(null);
      })
      .catch((e) => active && setError(errorMessage(e)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
    // load thay đổi mỗi lần render, chỉ nạp lại theo key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data, loading, error, reload, setData };
}
