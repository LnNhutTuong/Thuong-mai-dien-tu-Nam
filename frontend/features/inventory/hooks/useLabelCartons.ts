"use client";

import { useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { getLotCartons } from "../service";
import type { LotCartons } from "../types";

/** Mã thùng của các lô cần in tem (chỉ truyền lô thành phẩm), tra theo id lô. */
export function useLabelCartons(lotIds: number[]) {
  const [data, setData] = useState<Record<number, LotCartons>>({});
  const [error, setError] = useState<string | null>(null);
  const key = lotIds.join(",");

  useEffect(() => {
    if (!key) return;
    let active = true;
    Promise.all(key.split(",").map(async (id) => [Number(id), await getLotCartons(Number(id))] as const))
      .then((pairs) => active && setData(Object.fromEntries(pairs)))
      .catch((e) => {
        if (!active) return;
        const message = errorMessage(e);
        setError(message);
        notify.error("Không tải được mã thùng", message);
      });
    return () => {
      active = false;
    };
  }, [key]);

  return { data, error };
}
