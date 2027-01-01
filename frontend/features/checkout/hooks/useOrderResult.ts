"use client";

import { useCallback, useEffect, useState } from "react";
import { getActiveCartSessionId } from "@/shared/cartSession";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import * as service from "../service";
import type { CheckoutOrder } from "../types";

export function useOrderResult(orderCode: string) {
  const [order, setOrder] = useState<CheckoutOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!orderCode) return;
    setLoading(true);
    setError(null);
    try {
      const sid = getActiveCartSessionId(false);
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

  const cancelOrder = useCallback(async () => {
    if (!orderCode) return false;
    setCancelling(true);
    try {
      const sid = getActiveCartSessionId(false);
      const updated = await service.cancelOrderByCode(sid, orderCode);
      setOrder(updated);
      notify.success("Đã hủy đơn hàng thành công");
      return true;
    } catch (err) {
      notify.error("Không thể hủy đơn hàng", errorMessage(err));
      return false;
    } finally {
      setCancelling(false);
    }
  }, [orderCode]);

  return { order, loading, cancelling, error, reload, cancelOrder };
}
