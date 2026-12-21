"use client";

import { useState } from "react";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import type { ActionResult, Order } from "../types";

export interface OrderDetailModalProps {
  order: Order;
  canUpdate: boolean;
  onConfirm: (id: number) => Promise<ActionResult>;
  onShip: (id: number) => Promise<ActionResult>;
  onComplete: (id: number) => Promise<ActionResult>;
  onCancel: (id: number) => Promise<ActionResult>;
  onClose: () => void;
}

export function OrderDetailModal({
  order,
  canUpdate,
  onConfirm,
  onShip,
  onComplete,
  onCancel,
  onClose,
}: OrderDetailModalProps) {
  const [busy, setBusy] = useState(false);

  async function runAction(fn: (id: number) => Promise<ActionResult>) {
    setBusy(true);
    await fn(order.id);
    setBusy(false);
  }

  return (
    <Modal title={`Chi tiết đơn ${order.orderCode}`} onClose={onClose} className="max-w-3xl">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm sm:grid-cols-4">
          <div>
            <div className="text-xs text-slate-500">Khách hàng</div>
            <div className="font-semibold text-slate-900">{order.customerName}</div>
            {order.customerPhone && <div className="text-xs text-slate-500">{order.customerPhone}</div>}
          </div>
          <div>
            <div className="text-xs text-slate-500">Loại đơn</div>
            <div className="font-medium text-slate-900">{order.orderTypeLabel}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Trạng thái</div>
            <Badge variant={order.status === "completed" ? "success" : "brand"}>
              {order.statusLabel}
            </Badge>
          </div>
          <div>
            <div className="text-xs text-slate-500">Tổng giá trị</div>
            <div className="font-bold tabular-nums text-slate-900">
              {order.totalAmount.toLocaleString("vi-VN")} đ
            </div>
          </div>
        </div>

        {order.shippingAddress && (
          <div className="text-xs text-slate-600">
            <strong>Địa chỉ giao:</strong> {order.shippingAddress}
          </div>
        )}

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-3 py-2">Sản phẩm</th>
                <th className="px-3 py-2 text-right">SL</th>
                <th className="px-3 py-2 text-right">Đơn giá</th>
                <th className="px-3 py-2 text-right">Thành tiền</th>
                <th className="px-3 py-2">Phân bổ lô kho (FEFO)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {order.items.map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-2">
                    <div className="font-medium text-slate-900">{item.productName}</div>
                    <div className="font-mono text-slate-500">{item.sku}</div>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {item.quantity.toLocaleString("vi-VN")} {item.unit}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {item.unitPrice.toLocaleString("vi-VN")} đ
                  </td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">
                    {item.lineTotal.toLocaleString("vi-VN")} đ
                  </td>
                  <td className="px-3 py-2">
                    {item.allocations.length === 0 ? (
                      <span className="text-slate-400">Chưa giữ chỗ</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {item.allocations.map((a) => (
                          <span
                            key={a.id}
                            className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px]"
                          >
                            {a.lotCode}: {a.quantity} ({a.status === "issued" ? "Đã xuất" : a.status === "released" ? "Đã hủy" : "Giữ chỗ"})
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap gap-2">
            {canUpdate && order.status === "pending" && (
              <Button disabled={busy} onClick={() => void runAction(onConfirm)}>
                Xác nhận &amp; Giữ chỗ FEFO
              </Button>
            )}
            {canUpdate && order.status === "confirmed" && (
              <Button disabled={busy} onClick={() => void runAction(onShip)}>
                Xuất kho giao hàng (FEFO)
              </Button>
            )}
            {canUpdate && order.status === "shipping" && (
              <Button disabled={busy} onClick={() => void runAction(onComplete)}>
                Hoàn thành đơn
              </Button>
            )}
            {canUpdate && (order.status === "pending" || order.status === "confirmed") && (
              <Button
                variant="secondary"
                className="text-red-600"
                disabled={busy}
                onClick={() => void runAction(onCancel)}
              >
                Hủy đơn
              </Button>
            )}
          </div>
          <Button type="button" variant="secondary" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
    </Modal>
  );
}
