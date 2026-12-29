"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { REFRESH_MS, useAutoRefresh } from "@/shared/useAutoRefresh";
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
  mergeOrders,
  refundOrder,
  returnOrder,
  shipOrder,
  updateRecipient,
} from "../service";
import type {
  ActionResult,
  Order,
  OrderCreateInput,
  OrderProductOption,
  OrderProductPrice,
  OrderRecipientInput,
  OrderReturnInput,
  ShippingProviderCode,
} from "../types";

export function useOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<OrderProductOption[]>([]);
  const [priceMap, setPriceMap] = useState<Record<number, OrderProductPrice>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Giá bán ít đổi nên nạp ngầm chỉ lấy đơn và số tồn đặt được
  const discard = useAutoRefresh(
    () => Promise.all([listOrders(), listOrderProducts()]),
    ([nextOrders, nextProducts]) => {
      setOrders(nextOrders);
      setProducts(nextProducts);
      setError(null);
    },
    { everyMs: REFRESH_MS.shared },
  );

  const reload = useCallback(async () => {
    discard();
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
  }, [discard]);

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
        success: "Đã tạo đơn hàng và giữ hàng trong kho",
        error: "Tạo đơn hàng thất bại",
      }),
    confirm: (id: number) =>
      run(() => confirmOrder(id), {
        success: "Đã xác nhận đơn hàng",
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
    merge: (ids: number[]) =>
      run(() => mergeOrders(ids), {
        success: "Đã gộp đơn",
        error: "Gộp đơn thất bại",
      }),
    editRecipient: (id: number, input: OrderRecipientInput) =>
      run(() => updateRecipient(id, input), {
        success: "Đã cập nhật nơi nhận",
        error: "Cập nhật nơi nhận thất bại",
      }),
    returnGoods: (id: number, input: OrderReturnInput) =>
      run(() => returnOrder(id, input), {
        success: input.restock ? "Đã ghi nhận hoàn hàng và nhập lại kho" : "Đã ghi nhận hoàn hàng",
        error: "Ghi nhận hoàn hàng thất bại",
      }),
    refund: (id: number) =>
      run(() => refundOrder(id), {
        success: "Đã ghi nhận hoàn tiền cho khách",
        error: "Ghi nhận hoàn tiền thất bại",
      }),
    remove: (id: number) =>
      run(() => deleteOrder(id), {
        success: "Đã xóa đơn hàng",
        error: "Xóa đơn hàng thất bại",
      }),
  };
}
