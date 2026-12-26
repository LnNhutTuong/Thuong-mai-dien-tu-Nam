"use client";

import { Truck } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import type { ActionResult, Order, ShippingProviderCode } from "../types";

export interface OrderDetailModalProps {
  order: Order;
  canUpdate: boolean;
  onConfirm: (id: number) => Promise<ActionResult>;
  onCreateShipment: (id: number, provider: ShippingProviderCode) => Promise<ActionResult>;
  onShip: (id: number) => Promise<ActionResult>;
  onComplete: (id: number) => Promise<ActionResult>;
  onCancel: (id: number) => Promise<ActionResult>;
  onClose: () => void;
}

export function OrderDetailModal({
  order,
  canUpdate,
  onConfirm,
  onCreateShipment,
  onShip,
  onComplete,
  onCancel,
  onClose,
}: OrderDetailModalProps) {
  const [busy, setBusy] = useState(false);
  const [provider, setProvider] = useState<ShippingProviderCode>("ghtk");

  async function runAction(fn: () => Promise<ActionResult>) {
    setBusy(true);
    await fn();
    setBusy(false);
  }

  const canCreate3pl =
    canUpdate &&
    !order.trackingNo &&
    (order.status === "confirmed" || order.status === "paid");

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
            <div className="text-xs text-slate-500">Kênh &amp; Thanh toán</div>
            <div className="font-medium text-slate-900">{order.orderTypeLabel}</div>
            <div className="text-xs text-slate-600">
              {order.paymentMethod.toUpperCase()} · {order.paymentStatusLabel}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Trạng thái</div>
            <Badge variant={order.status === "completed" || order.status === "paid" ? "success" : "brand"}>
              {order.statusLabel}
            </Badge>
          </div>
          <div>
            <div className="text-xs text-slate-500">Tổng thanh toán</div>
            <div className="font-bold tabular-nums text-slate-900">
              {order.totalAmount.toLocaleString("vi-VN")} đ
            </div>
            {order.shippingFee > 0 && (
              <div className="text-[11px] text-slate-500">
                (Gồm ship {order.shippingFee.toLocaleString("vi-VN")} đ)
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          {order.shippingAddress && (
            <div>
              <strong>Địa chỉ giao:</strong> {order.shippingAddress}
            </div>
          )}
          {order.trackingNo && (
            <div className="rounded-md bg-emerald-50 px-2.5 py-1 font-mono font-semibold text-emerald-800">
              Vận đơn {order.shippingProvider?.toUpperCase()}: {order.trackingNo}
              {order.shippingStatusLabel ? ` · ${order.shippingStatusLabel}` : ""}
              {" · "}
              Thu hộ COD:{" "}
              {order.paymentMethod === "cod" && order.paymentStatus !== "paid"
                ? `${order.totalAmount.toLocaleString("vi-VN")} đ`
                : "0 đ"}
            </div>
          )}
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-3 py-2">Sản phẩm</th>
                <th className="px-3 py-2 text-right">SL</th>
                <th className="px-3 py-2 text-right">Đơn giá</th>
                <th className="px-3 py-2 text-right">Thành tiền</th>
                <th className="px-3 py-2">Lô kho (FEFO)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {order.items.map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-2">
                    <div className="font-medium text-slate-900">{item.productName}</div>
                    <div className="font-mono text-slate-500">
                      {item.sku}
                      {item.batchCode ? ` · Batch: ${item.batchCode}` : ""}
                    </div>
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
                            {a.lotCode}: {a.quantity} (
                            {a.status === "issued"
                              ? "Đã xuất"
                              : a.status === "restored"
                                ? "Đã hoàn kho"
                                : a.status === "released"
                                  ? "Đã hủy"
                                  : "Giữ chỗ"}
                            )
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

        {/* Tạo vận đơn 3PL 1 chạm (T09.4 & T10.5) */}
        {canCreate3pl && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
              <Truck className="h-4 w-4 text-emerald-700" />
              <span>Tạo vận đơn 3PL 1 chạm:</span>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as ShippingProviderCode)}
                className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
              >
                <option value="ghtk">GHTK (Giao Hàng Tiết Kiệm)</option>
                <option value="ghn">GHN (Giao Hàng Nhanh)</option>
                <option value="viettelpost">Viettel Post</option>
              </select>
            </div>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => void runAction(() => onCreateShipment(order.id, provider))}
            >
              Tạo vận đơn &amp; Xuất kho
            </Button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap gap-2">
            {canUpdate && order.status === "pending" && (
              <Button disabled={busy} onClick={() => void runAction(() => onConfirm(order.id))}>
                Xác nhận &amp; Giữ chỗ FEFO
              </Button>
            )}
            {canUpdate && (order.status === "confirmed" || order.status === "paid") && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void runAction(() => onShip(order.id))}
              >
                Xuất kho tự giao (không qua 3PL)
              </Button>
            )}
            {canUpdate && order.status === "shipping" && (
              <Button disabled={busy} onClick={() => void runAction(() => onComplete(order.id))}>
                Hoàn thành đơn
              </Button>
            )}
            {canUpdate &&
              (order.status === "pending" ||
                order.status === "paid" ||
                order.status === "confirmed") && (
                <Button
                  variant="secondary"
                  className="text-red-600"
                  disabled={busy}
                  onClick={() => void runAction(() => onCancel(order.id))}
                >
                  Hủy đơn (Hoàn tồn kho)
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
