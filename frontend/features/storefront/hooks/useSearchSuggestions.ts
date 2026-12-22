"use client";

import { useEffect, useState } from "react";
import * as service from "../service";
import type { StoreProduct } from "../types";

export interface UseSearchSuggestionsResult {
  suggestions: StoreProduct[];
  loading: boolean;
}

export function useSearchSuggestions(keyword: string, enabled: boolean): UseSearchSuggestionsResult {
  const [suggestions, setSuggestions] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(false);

  const trimmed = keyword.trim();

  useEffect(() => {
    if (!enabled || !trimmed) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    const timer = setTimeout(() => {
      service
        .listPublicProducts({ search: trimmed })
        .then((rows) => {
          if (active) setSuggestions(rows.slice(0, 5));
        })
        .catch(() => {
          if (active) setSuggestions([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [trimmed, enabled]);

  return { suggestions, loading };
}
