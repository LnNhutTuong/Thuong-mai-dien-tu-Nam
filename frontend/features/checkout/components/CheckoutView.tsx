"use client";

import { ArrowLeft, Clock, Lock, Minus, Plus, ShieldCheck, ShoppingBag, Trash2 } from "lucide-react";
import Link from "next/link";
import { Alert } from "@/shared/ui/Alert";
import { useCheckout } from "../hooks/useCheckout";
import { CheckoutAddressStep } from "./CheckoutAddressStep";
import { PaymentMethodStep } from "./PaymentMethodStep";
import { ShippingSelector } from "./ShippingSelector";
import { VietQRModal } from "./VietQRModal";

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function CheckoutView() {
  const {
    items,
    loadingCart,
    cartError,
    updateItemQty,
    removeItem,
    address,
    fieldErrors,
    updateField,
    quotes,
    totalWeightGrams,
    selectedProvider,
    setSelectedProvider,
    loadingShipping,
    shippingError,
    paymentMethod,
    setPaymentMethod,
    subtotal,
    shippingFee,
    grandTotal,
    reservation,
    remainingSeconds,
    submitting,
    submitError,
    submitOrder,
    pendingVietqrOrder,
    vietqrPaid,
    closeVietqrModal,
  } = useCheckout();

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/shop"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-[#9E3F35]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Quay lại Cửa hàng
          </Link>
          <h1 className="mt-1 font-serif text-2xl font-bold text-stone-900 sm:text-3xl">
            Thanh toán đơn hàng
          </h1>
        </div>

        {reservation && remainingSeconds > 0 && (
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-900">
            <Clock className="h-4 w-4 text-emerald-700" />
            <span>Đang giữ hàng cho bạn trong</span>
            <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-white">
              {formatCountdown(remainingSeconds)}
            </span>
          </div>
        )}
      </div>

      {cartError && <Alert message={cartError} />}

      {loadingCart ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="h-64 animate-pulse rounded-2xl bg-white" />
            <div className="h-44 animate-pulse rounded-2xl bg-white" />
          </div>
          <div className="h-80 animate-pulse rounded-2xl bg-white lg:col-span-5" />
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center space-y-4 rounded-2xl border border-stone-200 bg-white px-6 py-16 text-center">
          <ShoppingBag className="h-12 w-12 text-stone-300" />
          <h2 className="text-lg font-bold text-stone-900">Chưa có sản phẩm nào để thanh toán</h2>
          <p className="max-w-md text-sm text-stone-600">
            Hãy chọn các sản phẩm Nấm Vân Chi Đỏ sấy lạnh đạt chuẩn GACP-WHO vào giỏ hàng trước khi đặt mua.
          </p>
          <Link
            href="/shop"
            className="rounded-full bg-[#9E3F35] px-6 py-2.5 text-xs font-bold uppercase text-white hover:bg-[#823229]"
          >
            Khám phá cửa hàng
          </Link>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submitOrder();
          }}
          className="grid grid-cols-1 gap-6 lg:grid-cols-12"
        >
          {/* Cột trái: 3 bước Địa chỉ -> Vận chuyển -> Thanh toán */}
          <div className="space-y-5 lg:col-span-7">
            <CheckoutAddressStep
              address={address}
              errors={fieldErrors}
              onChange={updateField}
            />
            <ShippingSelector
              quotes={quotes}
              totalWeightGrams={totalWeightGrams}
              selectedProvider={selectedProvider}
              loading={loadingShipping}
              error={shippingError}
              onSelect={setSelectedProvider}
            />
            <PaymentMethodStep selected={paymentMethod} onSelect={setPaymentMethod} />
          </div>

          {/* Cột phải: Tóm tắt đơn hàng sticky */}
          <div className="lg:col-span-5">
            <div className="sticky top-24 space-y-4 rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs sm:p-6">
              <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-3">
                <h2 className="text-base font-bold text-stone-900">
                  Đơn hàng của bạn ({items.reduce((s, it) => s + it.quantity, 0)} món)
                </h2>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new Event("mct-open-cart"))}
                  className="cursor-pointer text-xs font-semibold text-[#9E3F35] hover:underline"
                >
                  Đổi món từ Giỏ hàng
                </button>
              </div>

              <ul className="max-h-80 space-y-3 overflow-y-auto pr-1">
                {items.map((it) => (
                  <li key={it.id} className="flex gap-3 text-sm">
                    <img
                      src={it.image}
                      alt={it.name}
                      className="h-16 w-16 shrink-0 rounded-lg bg-cream-deep object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-1 font-semibold text-stone-900">{it.name}</div>
                      <div className="text-xs text-stone-500">{it.packLabel}</div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="text-xs font-bold tabular-nums text-[#9E3F35]">
                          {it.lineTotal.toLocaleString("vi-VN")} ₫
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="Giảm số lượng"
                            onClick={() => void updateItemQty(it.id, it.quantity - 1)}
                            disabled={it.quantity <= 1}
                            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-stone-200 text-stone-700 hover:bg-stone-100 disabled:opacity-40"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-7 text-center text-xs font-semibold tabular-nums">
                            {it.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Tăng số lượng"
                            onClick={() => void updateItemQty(it.id, it.quantity + 1)}
                            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-stone-200 text-stone-700 hover:bg-stone-100"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            aria-label="Bỏ khỏi đơn này"
                            onClick={() => void removeItem(it.id)}
                            className="ml-1 cursor-pointer rounded-md p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="flex justify-end">
                <Link
                  href="/shop"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600 hover:text-[#9E3F35]"
                >
                  <Plus className="h-3.5 w-3.5" /> Chọn thêm sản phẩm khác
                </Link>
              </div>

              <div className="space-y-2 border-t border-stone-100 pt-3 text-sm">
                <div className="flex justify-between text-stone-600">
                  <span>Tạm tính</span>
                  <span className="font-medium tabular-nums text-stone-900">
                    {subtotal.toLocaleString("vi-VN")} ₫
                  </span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>Phí giao hàng</span>
                  <span className="font-medium tabular-nums text-stone-900">
                    {shippingFee.toLocaleString("vi-VN")} ₫
                  </span>
                </div>
                <div className="flex items-baseline justify-between border-t border-stone-200 pt-3">
                  <span className="font-bold text-stone-900">Tổng thanh toán</span>
                  <span className="text-xl font-bold tabular-nums text-[#9E3F35]">
                    {grandTotal.toLocaleString("vi-VN")} ₫
                  </span>
                </div>
              </div>

              {submitError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {submitError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#9E3F35] px-6 py-3.5 text-sm font-bold uppercase text-white shadow-md transition-colors hover:bg-[#823229] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Lock className="h-4 w-4" />
                {submitting
                  ? "Đang xử lý đơn hàng..."
                  : paymentMethod === "vietqr"
                    ? "Đặt hàng & Hiện mã VietQR"
                    : "Xác nhận đặt hàng"}
              </button>

              <div className="flex items-center justify-center gap-2 text-[11px] text-stone-500">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                <span>Chính hãng GACP-WHO · Có mã QR truy xuất nguồn gốc từng lô</span>
              </div>
            </div>
          </div>
        </form>
      )}

      {pendingVietqrOrder && (
        <VietQRModal
          order={pendingVietqrOrder}
          paid={vietqrPaid}
          onClose={closeVietqrModal}
        />
      )}
    </main>
  );
}
