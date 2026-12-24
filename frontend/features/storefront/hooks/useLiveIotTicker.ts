"use client";

import { useEffect, useState } from "react";
import * as service from "../service";
import type { LiveTicker } from "../types";

const REFRESH_MS = 45_000;

export interface UseLiveIotTickerResult {
  ticker: LiveTicker | null;
  loading: boolean;
}

export function useLiveIotTicker(): UseLiveIotTickerResult {
  const [ticker, setTicker] = useState<LiveTicker | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const load = () => {
      service
        .getLiveIotTicker()
        .then((data) => {
          if (active) setTicker(data);
        })
        .catch(() => {
          // Không làm lỗi giao diện Storefront khi API IoT tạm gián đoạn
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return { ticker, loading };
}
