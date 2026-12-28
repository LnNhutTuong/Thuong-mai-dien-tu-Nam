"use client";

import { useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { getPickList } from "../service";
import type { PickList } from "../types";

export function usePickList(orderIds: number[]) {
  const [pickList, setPickList] = useState<PickList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = orderIds.join(",");

  useEffect(() => {
    let cancelled = false;
    setPickList(null);
    setError(null);
    getPickList(key.split(",").map(Number))
      .then((data) => {
        if (!cancelled) setPickList(data);
      })
      .catch((e) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return { pickList, error };
}
