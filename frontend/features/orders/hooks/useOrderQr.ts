"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import type { Order } from "../types";

/** Ảnh QR mã đơn để in lên phiếu; null khi đang tạo. */
export function useOrderQr(orders: Order[]) {
  const [qrByOrder, setQrByOrder] = useState<Record<number, string> | null>(null);
  const key = orders.map((o) => `${o.id}:${o.orderCode}`).join(",");

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      key.split(",").map(async (entry) => {
        const [id, code] = entry.split(":");
        return [Number(id), await QRCode.toDataURL(code, { width: 200, margin: 0 })] as const;
      }),
    )
      .then((pairs) => {
        if (!cancelled) setQrByOrder(Object.fromEntries(pairs));
      })
      .catch(() => {
        if (!cancelled) setQrByOrder({});
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return qrByOrder;
}
