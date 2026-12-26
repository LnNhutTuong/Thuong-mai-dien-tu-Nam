"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import * as service from "../service";
import type { CheckoutOrder } from "../types";

const SESSION_KEY = "mct_cart_session_v1";

function getSessionId(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(SESSION_KEY) ?? "";
  } catch {
    return "";
  }
}

export function useOrderResult(orderCode: string) {
  const [order, setOrder] = useState<CheckoutOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!orderCode) return;
    setLoading(true);
    setError(null);
    try {
      const sid = getSessionId();
      const data = await service.fetchOrderByCode(sid, orderCode);
      setOrder(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [orderCode]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Nếu là đơn VietQR chưa thanh toán -> tự polling mỗi 3 giây cập nhật tức thì
  useEffect(() => {
    if (!order || order.paymentMethod !== "vietqr" || order.paymentStatus === "paid") return;
    const timer = setInterval(() => {
      void reload();
    }, 3000);
    return () => clearInterval(timer);
  }, [order, reload]);

  return { order, loading, error, reload };
}
