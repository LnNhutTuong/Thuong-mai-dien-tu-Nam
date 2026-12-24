"use client";

import { useEffect, useState } from "react";
import * as service from "../service";
import type { BatchIotSummary } from "../types";

export interface UseBatchIotSummaryResult {
  summary: BatchIotSummary | null;
  loading: boolean;
  notFound: boolean;
}

export function useBatchIotSummary(batchCode: string | null | undefined): UseBatchIotSummaryResult {
  const [summary, setSummary] = useState<BatchIotSummary | null>(null);
  const [loading, setLoading] = useState(Boolean(batchCode));
  const [notFound, setNotFound] = useState(false);

  const code = batchCode?.trim() ?? "";

  useEffect(() => {
    if (!code) {
      setSummary(null);
      setLoading(false);
      setNotFound(false);
      return;
    }

    let active = true;
    setLoading(true);
    setNotFound(false);

    service
      .getBatchIotSummary(code)
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch(() => {
        if (active) {
          setSummary(null);
          setNotFound(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [code]);

  return { summary, loading, notFound };
}
