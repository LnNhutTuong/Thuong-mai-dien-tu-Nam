"use client";

import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  Package,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { useOrderResult } from "../hooks/useOrderResult";

export interface OrderResultViewProps {
  orderCode: string;
}

const CUSTOMER_STATUS_LABEL: Record<string, string> = {
  pending: "Chờ xác nhận",
  paid: "Đã thanh toán",
  confirmed: "Đã xác nhận",
  shipping: "Đang giao hàng",
  completed: "Giao thành công",
  cancelled: "Đã hủy",
};

const STEPS = [
  { key: "placed", label: "Đã đặt hàng" },
  { key: "confirmed", label: "Xác nhận đơn" },
  { key: "shipping", label: "Đang giao hàng" },
  { key: "completed", label: "Hoàn thành" },
];

function currentStepIndex(status: string): number {
  if (status === "completed") return 3;
  if (status === "shipping") return 2;
  if (status === "paid" || status === "confirmed") return 1;
  return 0;
}

function splitCarrierFromNote(note: string | null): {
  carrierHint: string | null;
  cleanNote: string | null;
} {
  if (!note) return { carrierHint: null, cleanNote: null };
  const match = note.match(/\[(?:Phương thức giao hàng|Vận chuyển dự kiến):\s*([^\]]+)\]/);
  const carrierHint = match ? match[1].trim() : null;
  const cleanNote =
    note.replace(/\[(?:Phương thức giao hàng|Vận chuyển dự kiến):[^\]]+\]/g, "").trim() || null;
  return { carrierHint, cleanNote };
}

export function OrderResultView({ orderCode }: OrderResultViewProps) {
  const { order, loading, cancelling, error, reload, cancelOrder } = useOrderResult(orderCode);
  const [copied, setCopied] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  function copyCode(code: string) {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  if (loading && !order) {
    return (
      <main className="mx-auto max-w-4xl space-y-5 px-4 py-10 sm:px-6">
        <div className="h-56 animate-pulse rounded-2xl bg-white" />
        <div className="h-64 animate-pulse rounded-2xl bg-white" />
      </main>
    );
  }

  if (error || !order) {
    return (
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-12 sm:px-6">
        <Alert message={error || "Không tìm thấy đơn hàng"} />
        <Link
          href="/shop"
          className="inline-flex rounded-full bg-[#9E3F35] px-5 py-2.5 text-xs font-bold uppercase text-white"
        >
          Quay lại Cửa hàng
        </Link>
      </main>
    );
  }

  const isPaid = order.paymentStatus === "paid";
  const isCod = order.paymentMethod === "cod";
  const waitingOnlinePayment = !isPaid && !isCod && order.status !== "cancelled";
  const isCancelled = order.status === "cancelled";
  const activeStep = currentStepIndex(order.status);
  const friendlyStatus = waitingOnlinePayment
    ? "Chờ thanh toán"
    : (CUSTOMER_STATUS_LABEL[order.status] ?? order.statusLabel);
  const paymentBadgeText = isPaid
    ? "Đã thanh toán"
    : isCod
      ? "Thanh toán khi nhận hàng"
      : "Chờ thanh toán";
  const { carrierHint, cleanNote } = splitCarrierFromNote(order.note);

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6 sm:py-10">
      {/* 1. Thẻ xác nhận trạng thái đơn + Thanh tiến trình 4 bước */}
      <section className="overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-xs">
        <div
          className={`bg-gradient-to-b px-6 pb-6 pt-8 text-center ${
            waitingOnlinePayment ? "from-amber-50/80 to-white" : "from-emerald-50/80 to-white"
          }`}
        >
          <div
            className={`mx-auto mb-3.5 inline-flex h-16 w-16 items-center justify-center rounded-full ring-8 ${
              waitingOnlinePayment
                ? "bg-amber-100 text-amber-700 ring-amber-50"
                : "bg-emerald-100 text-emerald-700 ring-emerald-50"
            }`}
          >
            {waitingOnlinePayment ? (
              <Clock className="h-9 w-9" />
            ) : (
              <CheckCircle2 className="h-9 w-9" />
            )}
          </div>
          <h1 className="font-serif text-2xl font-bold text-stone-900 sm:text-3xl">
            {waitingOnlinePayment
              ? "Đã tạo đơn — Chờ thanh toán"
              : isPaid
                ? "Thanh toán & Đặt hàng thành công!"
                : "Đặt hàng thành công!"}
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-sm text-stone-600">
            {waitingOnlinePayment ? (
              <>
                Đơn hàng của <strong className="text-stone-900">{order.customerName}</strong> đã
                được giữ chỗ. Vui lòng hoàn tất chuyển khoản bên dưới để hệ thống tự động xác nhận
                đơn ngay lập tức.
              </>
            ) : (
              <>
                Cảm ơn <strong className="text-stone-900">{order.customerName}</strong> đã tin chọn
                Mộc Chi Thảo. Chúng tôi đã tiếp nhận đơn và sẽ sớm xác nhận giao hàng đến bạn.
              </>
            )}
          </p>

          {/* Mã đơn hàng + nút copy */}
          <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-stone-200 bg-white px-4 py-1.5 text-xs shadow-2xs">
            <span className="text-stone-500">Mã đơn hàng:</span>
            <span className="font-mono text-sm font-bold text-[#9E3F35]">{order.orderCode}</span>
            <button
              type="button"
              onClick={() => copyCode(order.orderCode)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-700 hover:bg-stone-200"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-emerald-600" /> Đã sao chép
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" /> Sao chép
                </>
              )}
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
            <span className="rounded-full bg-stone-100 px-3 py-1 font-semibold text-stone-800">
              {friendlyStatus}
            </span>
            <span
              className={`rounded-full px-3 py-1 font-semibold ${
                isPaid
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
              }`}
            >
              {order.paymentMethodLabel} · {paymentBadgeText}
            </span>
          </div>

          {/* Thanh tiến trình đơn hàng 4 bước */}
          {!isCancelled && (
            <div className="mx-auto mt-7 max-w-2xl">
              <div className="grid grid-cols-4 gap-2">
                {STEPS.map((st, idx) => {
                  const done = idx <= activeStep;
                  return (
                    <div key={st.key} className="flex flex-col items-center gap-1.5">
                      <div className="flex w-full items-center">
                        <div
                          className={`h-0.5 flex-1 ${
                            idx === 0 ? "bg-transparent" : done ? "bg-emerald-500" : "bg-stone-200"
                          }`}
                        />
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                            done
                              ? "bg-emerald-600 text-white"
                              : "border border-stone-300 bg-white text-stone-400"
                          }`}
                        >
                          {done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                        </span>
                        <div
                          className={`h-0.5 flex-1 ${
                            idx === STEPS.length - 1
                              ? "bg-transparent"
                              : idx < activeStep
                                ? "bg-emerald-500"
                                : "bg-stone-200"
                          }`}
                        />
                      </div>
                      <span
                        className={`text-[11px] font-medium ${
                          done ? "text-emerald-800" : "text-stone-400"
                        }`}
                      >
                        {st.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Nút mở cổng VNPay / MoMo nếu chưa thanh toán */}
          {!isPaid && order.payment?.paymentUrl && (
            <div className="mt-6">
              <a
                href={order.payment.paymentUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-[#9E3F35] px-6 py-2.5 text-xs font-bold uppercase text-white shadow-sm hover:bg-[#823229]"
              >
                Tiếp tục thanh toán qua {order.paymentMethod.toUpperCase()}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}

          {/* Mã VietQR ngay trên trang nếu khách đóng popup trước khi chuyển khoản */}
          {!isPaid && order.paymentMethod === "vietqr" && order.payment?.qrImageUrl && (
            <div className="mx-auto mt-6 max-w-sm rounded-2xl border border-amber-200 bg-cream/60 p-4">
              <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#9E3F35]">
                <QrCode className="h-4 w-4" /> Quét mã VietQR để hoàn tất thanh toán
              </div>
              <img
                src={order.payment.qrImageUrl}
                alt={`VietQR ${order.orderCode}`}
                className="mx-auto h-44 w-44 rounded-lg bg-white p-1.5 shadow-2xs"
              />
              <p className="mt-2 font-mono text-xs font-bold text-stone-800">
                Nội dung CK: {order.payment.transferContent}
              </p>
              <button
                type="button"
                onClick={() => void reload()}
                className="mt-2 inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#9E3F35] hover:underline"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Kiểm tra trạng thái thanh toán
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. Thông tin người nhận & Giao hàng */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <section className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <h2 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-stone-500">
            <MapPin className="h-4 w-4 text-[#9E3F35]" /> Thông tin nhận hàng
          </h2>
          <div className="space-y-1.5 text-sm text-stone-700">
            <div className="font-bold text-stone-900">
              {order.customerName}
              {order.customerPhone && (
                <span className="ml-2 font-normal text-stone-600">{order.customerPhone}</span>
              )}
            </div>
            {order.shippingAddress && (
              <p className="text-sm leading-relaxed text-stone-600">{order.shippingAddress}</p>
            )}
            {cleanNote && (
              <p className="rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">
                <strong>Ghi chú:</strong> {cleanNote}
              </p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <h2 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-stone-500">
            <Truck className="h-4 w-4 text-[#9E3F35]" /> Thông tin giao hàng
          </h2>
          {order.trackingNo ? (
            <div className="space-y-2 text-sm text-stone-700">
              <div>
                Đơn vị giao hàng:{" "}
                <strong className="uppercase text-stone-900">{order.shippingProvider}</strong>
              </div>
              <div>
                Mã vận đơn:{" "}
                <span className="rounded-md bg-stone-100 px-2.5 py-0.5 font-mono text-xs font-bold text-[#9E3F35]">
                  {order.trackingNo}
                </span>
              </div>
              {order.shippingStatusLabel && (
                <div className="text-xs text-emerald-700">
                  Trạng thái hiện tại: <strong>{order.shippingStatusLabel}</strong>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-1.5 text-sm text-stone-600">
              {carrierHint && (
                <div>
                  Đơn vị dự kiến: <strong className="text-stone-900">{carrierHint}</strong>
                </div>
              )}
              <p className="text-xs leading-relaxed text-stone-500">
                Đơn hàng đang được Mộc Chi Thảo kiểm tra, đóng gói cẩn thận và sớm bàn giao cho đơn
                vị vận chuyển.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* 3. Chi tiết sản phẩm & Tổng thanh toán */}
      <section className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-stone-500">
          <Package className="h-4 w-4 text-[#9E3F35]" /> Chi tiết đơn hàng (
          {order.items.reduce((s, it) => s + it.quantity, 0)} sản phẩm)
        </h2>

        <div className="divide-y divide-stone-100">
          {order.items.map((it) => (
            <div key={it.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="space-y-1">
                <div className="text-sm font-bold text-stone-900">{it.productName}</div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                  <span>
                    Số lượng: <strong className="text-stone-700">{it.quantity} {it.unit}</strong>
                  </span>
                  <span>·</span>
                  <span className="tabular-nums">
                    Đơn giá: {it.unitPrice.toLocaleString("vi-VN")} ₫
                  </span>
                  {it.batchCode && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
                      <ShieldCheck className="h-3 w-3" /> Lô truy xuất: {it.batchCode}
                    </span>
                  )}
                </div>
              </div>
              <div className="text-sm font-bold tabular-nums text-[#9E3F35]">
                {it.lineTotal.toLocaleString("vi-VN")} ₫
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 space-y-2 rounded-xl bg-cream/60 p-4 text-sm">
          <div className="flex justify-between text-stone-600">
            <span>Tạm tính</span>
            <span className="font-medium tabular-nums text-stone-900">
              {order.subtotalAmount.toLocaleString("vi-VN")} ₫
            </span>
          </div>
          <div className="flex justify-between text-stone-600">
            <span>Phí giao hàng</span>
            <span className="font-medium tabular-nums text-stone-900">
              {order.shippingFee.toLocaleString("vi-VN")} ₫
            </span>
          </div>
          {order.discountAmount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Giảm giá</span>
              <span className="font-medium tabular-nums">
                -{order.discountAmount.toLocaleString("vi-VN")} ₫
              </span>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-stone-200/80 pt-3">
            <span className="font-bold text-stone-900">Tổng thanh toán</span>
            <span className="text-xl font-bold tabular-nums text-[#9E3F35]">
              {order.totalAmount.toLocaleString("vi-VN")} ₫
            </span>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap justify-center gap-3 pt-1">
        {(order.status === "pending" || order.status === "paid") && (
          <button
            type="button"
            disabled={cancelling}
            onClick={() => setConfirmCancel(true)}
            className="cursor-pointer rounded-full border border-rose-300 bg-white px-7 py-3 text-xs font-bold uppercase text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60"
          >
            {cancelling ? "Đang hủy..." : "Hủy đơn hàng"}
          </button>
        )}
        <Link
          href="/shop"
          className="rounded-full bg-[#9E3F35] px-7 py-3 text-xs font-bold uppercase text-white shadow-sm transition-colors hover:bg-[#823229]"
        >
          Tiếp tục mua sắm
        </Link>
        <Link
          href="/"
          className="rounded-full border border-stone-300 bg-white px-7 py-3 text-xs font-bold uppercase text-stone-700 transition-colors hover:bg-stone-50"
        >
          Về Trang chủ
        </Link>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        title="Xác nhận hủy đơn hàng"
        description={`Bạn có chắc muốn hủy đơn ${order.orderCode}? Số lượng sản phẩm sẽ được hoàn trả lại kho ngay lập tức.`}
        confirmLabel="Xác nhận hủy đơn"
        loadingLabel="Đang hủy..."
        cancelLabel="Giữ lại đơn"
        loading={cancelling}
        onConfirm={async () => {
          const ok = await cancelOrder();
          if (ok) setConfirmCancel(false);
        }}
        onCancel={() => setConfirmCancel(false)}
      />
    </main>
  );
}
