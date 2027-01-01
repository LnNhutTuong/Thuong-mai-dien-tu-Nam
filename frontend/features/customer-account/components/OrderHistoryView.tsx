"use client";

import { ExternalLink, FileDown, ShoppingBag, Truck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import type { CustomerOrder } from "../types";

export interface OrderHistoryViewProps {
  orders: CustomerOrder[];
  busy?: boolean;
  onDownloadPdf: (orderCode: string) => Promise<void>;
  onCancelOrder?: (orderCode: string) => Promise<boolean>;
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

function resolveOrderItemImage(sku: string, productName: string): string {
  const s = `${sku} ${productName}`.toLowerCase();
  if (s.includes("vien") || s.includes("viên")) return "/images/prod-vien-nang.jpg";
  if (s.includes("cao") || s.includes("chiết")) return "/images/prod-cao-vien.jpg";
  if (s.includes("tra") || s.includes("trà")) return "/images/prod-tra.jpg";
  if (s.includes("combo")) return "/images/prod-combo.jpg";
  if (s.includes("phoi") || s.includes("phôi")) return "/images/prod-phoi.jpg";
  return "/images/prod-say-lanh.jpg";
}

function resolveOrderItemHref(sku: string, productName: string): string {
  const s = `${sku} ${productName}`.toLowerCase();
  if (s.includes("combo")) return "/shop/products/combo-qua-tang-nam-va-tra-van-chi-do";
  if (s.includes("vien") || s.includes("viên")) return "/shop/products/vien-nang-beta-glucan-van-chi-do";
  if (s.includes("cao") || s.includes("chiết")) return "/shop/products/cao-chiet-long-van-chi-do";
  if (s.includes("tra") || s.includes("trà")) return "/shop/products/tra-tui-loc-van-chi-do-30-tui";
  if (s.includes("phoi") || s.includes("phôi")) return "/shop/products/bich-phoi-giong-van-chi-do-chuan";
  if (s.includes("vcd-sl") || s.includes("sấy lạnh")) return "/shop/products/nam-van-chi-do-say-lanh-nguyen-tai";
  return `/shop/search?q=${encodeURIComponent(productName)}`;
}

function shortPaymentTag(method: string, status: string): string {
  const m =
    method === "cod"
      ? "COD"
      : method === "vietqr"
        ? "VietQR"
        : method === "vnpay"
          ? "VNPay"
          : method === "momo"
            ? "MoMo"
            : method.toUpperCase();
  const s = status === "paid" ? "Đã thanh toán" : status === "refunded" ? "Đã hoàn tiền" : "Chưa thanh toán";
  return `${m} · ${s}`;
}

export function OrderHistoryView({
  orders,
  busy = false,
  onDownloadPdf,
  onCancelOrder,
}: OrderHistoryViewProps) {
  const [cancellingCode, setCancellingCode] = useState<string | null>(null);

  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center space-y-3 rounded-2xl border border-stone-200/80 bg-white px-6 py-14 text-center shadow-xs">
        <ShoppingBag className="h-10 w-10 text-stone-300" />
        <p className="text-sm font-semibold text-stone-800">Bạn chưa có đơn hàng nào</p>
        <p className="text-xs text-stone-500">
          Các đơn đặt bằng số điện thoại này sẽ tự động hiển thị tại đây.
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
                  ? "border-stone-200/70 opacity-85"
                  : "border-stone-200/80"
            }`}
          >
            {/* Đầu thẻ gọn gàng: Mã đơn, Ngày đặt, Trạng thái & Phương thức */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 bg-[#FCFAF8] px-5 py-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-stone-900">
                  {ord.orderCode}
                </span>
                <span className="text-stone-300">·</span>
                <span className="text-stone-500">
                  {new Date(ord.createdAt).toLocaleDateString("vi-VN")}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-stone-500">
                  {shortPaymentTag(ord.paymentMethod, ord.paymentStatus)}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-semibold ${
                    STATUS_BADGE[ord.status] ?? "border-stone-200 bg-stone-100 text-stone-600"
                  }`}
                >
                  {ord.statusLabel}
                </span>
              </div>
            </div>

            {/* Danh sách sản phẩm kèm ảnh thu nhỏ */}
            <div className="divide-y divide-stone-100 px-5">
              {ord.items.map((it) => (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-3 py-3.5 text-sm"
                >
                  <Link
                    href={resolveOrderItemHref(it.sku, it.productName)}
                    className="group flex min-w-0 items-center gap-3.5"
                  >
                    <img
                      src={resolveOrderItemImage(it.sku, it.productName)}
                      alt={it.productName}
                      className="h-14 w-14 shrink-0 rounded-xl border border-stone-200/80 bg-stone-50 object-cover transition-transform group-hover:scale-105"
                    />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-stone-900 transition-colors group-hover:text-[#9E3F35]">
                        {it.productName}
                      </div>
                      <div className="mt-0.5 text-xs text-stone-500">
                        Số lượng: {it.quantity} {it.unit}
                      </div>
                    </div>
                  </Link>
                  <div className="shrink-0 font-semibold tabular-nums text-stone-800">
                    {it.lineTotal.toLocaleString("vi-VN")} ₫
                  </div>
                </div>
              ))}
            </div>

            {/* Chân thẻ: Tổng tiền, Mã vận đơn (nếu có) & 2 nút thao tác */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 bg-stone-50/50 px-5 py-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-stone-500">Tổng tiền:</span>
                  <span className="text-base font-bold tabular-nums text-[#9E3F35]">
                    {ord.totalAmount.toLocaleString("vi-VN")} ₫
                  </span>
                </div>
                {ord.trackingNo && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
                    <Truck className="h-3.5 w-3.5" />
                    <span>
                      {ord.shippingProvider?.toUpperCase()} · {ord.trackingNo}
                    </span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {onCancelOrder && (ord.status === "pending" || ord.status === "paid") && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setCancellingCode(ord.orderCode)}
                    className="inline-flex cursor-pointer items-center rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50"
                  >
                    Hủy đơn
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void onDownloadPdf(ord.orderCode)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-300 hover:bg-stone-50"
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

      {onCancelOrder && (
        <ConfirmDialog
          open={Boolean(cancellingCode)}
          title="Xác nhận hủy đơn hàng"
          description={`Bạn có chắc muốn hủy đơn ${cancellingCode ?? ""}? Số lượng sản phẩm sẽ được hoàn trả lại kho ngay lập tức.`}
          confirmLabel="Xác nhận hủy đơn"
          loadingLabel="Đang hủy..."
          cancelLabel="Giữ lại đơn"
          loading={busy}
          onConfirm={async () => {
            if (!cancellingCode) return;
            const ok = await onCancelOrder(cancellingCode);
            if (ok) setCancellingCode(null);
          }}
          onCancel={() => setCancellingCode(null)}
        />
      )}
    </div>
  );
}
