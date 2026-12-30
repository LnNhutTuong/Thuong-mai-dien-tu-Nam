"use client";

import { ExternalLink, FileDown, Package, ShoppingBag, Truck } from "lucide-react";
import Link from "next/link";
import type { CustomerOrder } from "../types";

export interface OrderHistoryViewProps {
  orders: CustomerOrder[];
  onDownloadPdf: (orderCode: string) => Promise<void>;
}

const STATUS_BADGE: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800 border-amber-200/80",
  paid: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  confirmed: "bg-sky-50 text-sky-700 border-sky-200/80",
  shipping: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
  completed: "bg-emerald-50 text-emerald-800 border-emerald-200",
  cancelled: "bg-stone-100 text-stone-500 border-stone-200",
};

const ACTIVE_STATUSES = new Set(["pending", "paid", "confirmed", "shipping"]);

export function OrderHistoryView({ orders, onDownloadPdf }: OrderHistoryViewProps) {
  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center space-y-3 rounded-2xl border border-stone-200/80 bg-white px-6 py-14 text-center shadow-xs">
        <ShoppingBag className="h-10 w-10 text-stone-300" />
        <p className="text-sm font-semibold text-stone-800">Bạn chưa có đơn hàng nào</p>
        <p className="text-xs text-stone-500">
          Các đơn đặt bằng số điện thoại tài khoản này sẽ tự động đồng bộ vào đây.
        </p>
        <Link
          href="/shop"
          className="rounded-xl bg-[#9E3F35] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#823229]"
        >
          Khám phá sản phẩm
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {orders.map((ord) => {
        const isActive = ACTIVE_STATUSES.has(ord.status);
        const isCancelled = ord.status === "cancelled";

        return (
          <article
            key={ord.id}
            className={`overflow-hidden rounded-2xl border bg-white shadow-xs transition-colors ${
              isActive
                ? "border-[#E5C9BE] border-l-4 border-l-[#9E3F35]"
                : isCancelled
                  ? "border-stone-200/70 opacity-80"
                  : "border-stone-200/80"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 bg-[#FCFAF8] px-5 py-3.5 text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-sm font-bold text-stone-900">
                  {ord.orderCode}
                </span>
                <span className="text-stone-400">·</span>
                <span className="text-stone-500">
                  {new Date(ord.createdAt).toLocaleString("vi-VN")}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-semibold ${
                    STATUS_BADGE[ord.status] ?? "border-stone-200 bg-stone-100 text-stone-600"
                  }`}
                >
                  {ord.statusLabel}
                </span>
                <span className="text-stone-500">
                  {ord.paymentMethodLabel} ({ord.paymentStatusLabel})
                </span>
              </div>
            </div>

            <div className="divide-y divide-stone-100 px-5">
              {ord.items.map((it) => (
                <div
                  key={it.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div className="flex items-start gap-2.5">
                    <Package className="mt-0.5 h-4 w-4 shrink-0 text-stone-400" />
                    <div>
                      <div className="font-medium text-stone-900">{it.productName}</div>
                      <div className="text-xs text-stone-500">
                        SL: {it.quantity} {it.unit}
                        {it.batchCode && (
                          <span className="ml-2 text-stone-500">· Lô: {it.batchCode}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="font-semibold tabular-nums text-stone-800">
                    {it.lineTotal.toLocaleString("vi-VN")} ₫
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 bg-stone-50/50 px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600">
                {ord.trackingNo && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
                    <Truck className="h-3.5 w-3.5" />
                    <span>
                      {ord.shippingProvider?.toUpperCase()}:{" "}
                      <strong className="font-mono">{ord.trackingNo}</strong>
                    </span>
                  </span>
                )}
                <div className="flex items-baseline gap-1.5">
                  <span className="text-stone-500">Tổng thanh toán:</span>
                  <span className="text-base font-bold tabular-nums text-[#9E3F35]">
                    {ord.totalAmount.toLocaleString("vi-VN")} ₫
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void onDownloadPdf(ord.orderCode)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-300 hover:bg-stone-50"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Hóa đơn PDF</span>
                </button>
                <Link
                  href={`/shop/orders/${encodeURIComponent(ord.orderCode)}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#9E3F35] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#823229]"
                >
                  <span>Chi tiết</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
