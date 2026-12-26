"use client";

import { CheckCircle2, Loader2, Package, Truck } from "lucide-react";
import type { ShippingProviderCode, ShippingQuote } from "../types";

export interface ShippingSelectorProps {
  quotes: ShippingQuote[];
  totalWeightGrams: number;
  selectedProvider: ShippingProviderCode;
  loading: boolean;
  error: string | null;
  onSelect: (provider: ShippingProviderCode) => void;
}

export function ShippingSelector({
  quotes,
  totalWeightGrams,
  selectedProvider,
  loading,
  error,
  onSelect,
}: ShippingSelectorProps) {
  return (
    <section className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#9E3F35]/10 text-[#9E3F35]">
            <Truck className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-bold text-stone-900">2. Đơn vị giao hàng</h2>
            <p className="text-xs text-stone-500">
              Phí giao hàng được tính tự động theo Tỉnh/Thành nhận &amp; khối lượng đơn
            </p>
          </div>
        </div>
        {totalWeightGrams > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700 tabular-nums">
            <Package className="h-3.5 w-3.5 text-stone-500" />
            Tổng khối lượng: {totalWeightGrams.toLocaleString("vi-VN")}g
          </span>
        )}
      </div>

      {error && (
        <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-6 text-xs text-stone-500">
          <Loader2 className="h-4 w-4 animate-spin text-[#9E3F35]" />
          Đang tính cước vận chuyển GHTK / GHN / Viettel Post...
        </div>
      ) : quotes.length === 0 ? (
        <p className="py-4 text-center text-xs text-stone-500">
          Vui lòng chọn Tỉnh / Thành phố ở mục 1 để xem phí giao hàng tự động.
        </p>
      ) : (
        <div className="space-y-2.5">
          {quotes.map((q) => {
            const active = q.provider === selectedProvider;
            return (
              <button
                key={q.provider}
                type="button"
                onClick={() => onSelect(q.provider)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-all ${
                  active
                    ? "border-[#9E3F35] bg-[#9E3F35]/5 shadow-2xs"
                    : "border-stone-200 hover:border-stone-300 hover:bg-stone-50/70"
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      active
                        ? "border-[#9E3F35] bg-[#9E3F35] text-white"
                        : "border-stone-300 bg-white"
                    }`}
                  >
                    {active && <CheckCircle2 className="h-3.5 w-3.5" />}
                  </span>
                  <div>
                    <div className="text-sm font-bold text-stone-900">{q.providerName}</div>
                    <div className="text-xs text-stone-600">
                      {q.serviceName} · Dự kiến {q.estimatedDays}
                    </div>
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-sm font-bold text-[#9E3F35]">
                    {q.totalFee.toLocaleString("vi-VN")} ₫
                  </div>
                  {q.insuranceFee > 0 && (
                    <div className="text-[11px] text-stone-500">
                      Gồm bảo hiểm {q.insuranceFee.toLocaleString("vi-VN")} ₫
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
