"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { REFRESH_MS, useAutoRefresh } from "@/shared/useAutoRefresh";
import { getStockAlerts } from "../service";
import type { StockAlerts } from "../types";

export function useStockAlerts() {
  const [alerts, setAlerts] = useState<StockAlerts | null>(null);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((next: StockAlerts) => {
    setAlerts(next);
    setError(null);
  }, []);

  useAutoRefresh(getStockAlerts, apply, { everyMs: REFRESH_MS.shared });

  useEffect(() => {
    getStockAlerts()
      .then(apply)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [apply]);

  return { alerts, error };
}
