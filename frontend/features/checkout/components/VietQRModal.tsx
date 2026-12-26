"use client";

import { Check, CheckCircle2, Copy, Loader2, ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import type { CheckoutOrder } from "../types";

export interface VietQRModalProps {
  order: CheckoutOrder;
  paid: boolean;
  onClose: () => void;
}

export function VietQRModal({ order, paid, onClose }: VietQRModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const payment = order.payment;

  function copyText(key: string, value: string | null | undefined) {
    if (!value) return;
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-100 bg-[#4A120E] px-5 py-4 text-amber-50">
          <div>
            <h3 className="text-base font-bold uppercase">Thanh toán VietQR tự động</h3>
            <p className="text-xs text-amber-200/90">Mã đơn: {order.orderCode}</p>
          </div>
          <button
            type="button"
            aria-label="Đóng cửa sổ VietQR"
            onClick={onClose}
            className="rounded-full p-1.5 text-amber-200 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {paid ? (
            <div className="flex flex-col items-center justify-center space-y-3 py-8 text-center">
              <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-9 w-9" />
              </span>
              <h4 className="text-lg font-bold text-emerald-800">Đã nhận thanh toán thành công!</h4>
              <p className="text-sm text-stone-600">
                Hệ thống đang tự động chuyển bạn sang trang chi tiết đơn hàng...
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-col items-center rounded-2xl border border-stone-200 bg-cream/60 p-4">
                {payment?.qrImageUrl ? (
                  <img
                    src={payment.qrImageUrl}
                    alt={`Mã VietQR cho đơn ${order.orderCode}`}
                    className="h-56 w-56 rounded-xl bg-white object-contain p-2 shadow-xs"
                  />
                ) : (
                  <div className="flex h-56 w-56 items-center justify-center rounded-xl bg-white text-xs text-stone-500">
                    Đang tạo mã QR...
                  </div>
                )}
                <div className="mt-3 flex items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Đang chờ chuyển khoản · Tự động xác nhận trong vài giây
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-stone-500">Ngân hàng</span>
                  <span className="font-bold text-stone-900">
                    {payment?.bankCode || "VCB"} · {payment?.accountName || "CONG TY TNHH MOC CHI THAO"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-stone-500">Số tài khoản</span>
                  <button
                    type="button"
                    onClick={() => copyText("acc", payment?.accountNo)}
                    className="inline-flex items-center gap-1.5 font-mono font-bold text-stone-900 hover:text-[#9E3F35]"
                  >
                    {payment?.accountNo || "0123456789"}
                    {copiedKey === "acc" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-stone-400" />
                    )}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-stone-500">Số tiền chính xác</span>
                  <button
                    type="button"
                    onClick={() => copyText("amt", String(Math.round(order.totalAmount)))}
                    className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-[#9E3F35]"
                  >
                    {order.totalAmount.toLocaleString("vi-VN")} ₫
                    {copiedKey === "amt" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-stone-400" />
                    )}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-stone-200 pt-2">
                  <span className="text-stone-500">Nội dung chuyển khoản</span>
                  <button
                    type="button"
                    onClick={() => copyText("memo", payment?.transferContent)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-amber-100 px-2 py-0.5 font-mono font-bold text-amber-950"
                  >
                    {payment?.transferContent || order.orderCode}
                    {copiedKey === "memo" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-amber-700" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 text-xs text-stone-500">
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <ShieldCheck className="h-4 w-4" /> Chuyển khoản nhanh VietQR 24/7
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="font-semibold text-stone-700 underline hover:text-[#9E3F35]"
                >
                  Xem trạng thái đơn hàng →
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
