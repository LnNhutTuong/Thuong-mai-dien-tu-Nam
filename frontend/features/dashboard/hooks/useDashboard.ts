"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { REFRESH_MS, useAutoRefresh } from "@/shared/useAutoRefresh";
import { getDashboard } from "../service";
import type { Dashboard, DateRange } from "../types";

export function useDashboard({ from, to }: DateRange) {
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((next: Dashboard) => {
    // Số không đổi thì giữ object cũ, để biểu đồ không vẽ lại mỗi lượt tự cập nhật
    setData((prev) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    setError(null);
  }, []);
  const discard = useAutoRefresh(useCallback(() => getDashboard({ from, to }), [from, to]), apply, {
    everyMs: REFRESH_MS.shared,
  });

  useEffect(() => {
    let current = true;
    discard();
    setLoading(true);
    getDashboard({ from, to })
      .then((next) => current && apply(next))
      .catch((e: unknown) => current && setError(errorMessage(e)))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [from, to, apply, discard]);

  return { data, loading, error };
}
