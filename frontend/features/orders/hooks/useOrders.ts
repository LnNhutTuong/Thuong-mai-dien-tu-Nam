"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import {
  cancelOrder,
  completeOrder,
  confirmOrder,
  createOrder,
  createOrderShipment,
  deleteOrder,
  listOrderPriceMap,
  listOrderProducts,
  listOrders,
  shipOrder,
} from "../service";
import type {
  ActionResult,
  Order,
  OrderCreateInput,
  OrderProductOption,
  OrderProductPrice,
  ShippingProviderCode,
} from "../types";

export function useOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<OrderProductOption[]>([]);
  const [priceMap, setPriceMap] = useState<Record<number, OrderProductPrice>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextOrders, nextProducts, nextPriceMap] = await Promise.all([
        listOrders(),
        listOrderProducts(),
        listOrderPriceMap(),
      ]);
      setOrders(nextOrders);
      setProducts(nextProducts);
      setPriceMap(nextPriceMap);
    } catch (e) {
      const msg = errorMessage(e);
      setError(msg);
      notify.error("Tải danh sách đơn hàng thất bại", msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const run = useCallback(
    async (
      action: () => Promise<unknown>,
      messages: { success: string; error: string },
    ): Promise<ActionResult> => {
      try {
        await action();
        await reload();
        notify.success(messages.success);
        return { ok: true };
      } catch (e) {
        const msg = errorMessage(e);
        notify.error(messages.error, msg);
        return { ok: false, error: msg };
      }
    },
    [reload],
  );

  return {
    orders,
    products,
    priceMap,
    loading,
    error,
    reload,
    create: (input: OrderCreateInput) =>
      run(() => createOrder(input), {
        success: "Tạo đơn hàng thành công",
        error: "Tạo đơn hàng thất bại",
      }),
    confirm: (id: number) =>
      run(() => confirmOrder(id), {
        success: "Đã xác nhận đơn hàng & giữ chỗ kho (FEFO)",
        error: "Xác nhận đơn hàng thất bại",
      }),
    createShipment: (id: number, provider: ShippingProviderCode) =>
      run(() => createOrderShipment(id, provider), {
        success: `Đã tạo vận đơn ${provider.toUpperCase()} 1 chạm & xuất kho`,
        error: "Tạo vận đơn 3PL thất bại",
      }),
    ship: (id: number) =>
      run(() => shipOrder(id), {
        success: "Đã xuất kho giao hàng (FEFO)",
        error: "Xuất kho giao hàng thất bại",
      }),
    complete: (id: number) =>
      run(() => completeOrder(id), {
        success: "Đơn hàng đã hoàn thành",
        error: "Hoàn thành đơn hàng thất bại",
      }),
    cancel: (id: number) =>
      run(() => cancelOrder(id), {
        success: "Đã hủy đơn hàng & hoàn tồn kho",
        error: "Hủy đơn hàng thất bại",
      }),
    remove: (id: number) =>
      run(() => deleteOrder(id), {
        success: "Đã xóa đơn hàng",
        error: "Xóa đơn hàng thất bại",
      }),
  };
}
