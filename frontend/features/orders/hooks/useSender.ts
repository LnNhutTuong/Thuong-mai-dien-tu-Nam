"use client";

import { useEffect, useState } from "react";
import { getSender } from "../service";
import type { Sender } from "../types";

export function useSender() {
  const [sender, setSender] = useState<Sender | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getSender()
      .then((data) => {
        if (!cancelled) setSender(data);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Không tải được người gửi");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { sender, error };
}
