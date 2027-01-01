"use client";

import { CheckCircle2, Loader2, Package, Truck } from "lucide-react";
import { useMemo } from "react";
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
  loading,
  error,
}: ShippingSelectorProps) {
  // Tự động áp dụng mức cước tối ưu nhất theo cân nặng & địa chỉ (Admin sẽ chọn hãng giao khi tạo vận đơn)
  const standardQuote = useMemo(() => {
    if (quotes.length === 0) return null;
    return [...quotes].sort((a, b) => a.totalFee - b.totalFee)[0];
  }, [quotes]);

  return (
    <section className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#9E3F35]/10 text-[#9E3F35]">
            <Truck className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-bold text-stone-900">2. Phí vận chuyển</h2>
            <p className="text-xs text-stone-500">
              Tính tự động theo địa chỉ nhận hàng &amp; khối lượng đơn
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
        <div className="flex items-center justify-center gap-2 py-5 text-xs text-stone-500">
          <Loader2 className="h-4 w-4 animate-spin text-[#9E3F35]" />
          Đang tính phí giao hàng tự động...
        </div>
      ) : !standardQuote ? (
        <p className="py-4 text-center text-xs text-stone-500">
          Vui lòng chọn Tỉnh / Thành phố ở mục 1 để hệ thống tự tính phí giao hàng.
        </p>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5C9BE] bg-[#FDF8F4] p-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#9E3F35] text-white">
              <CheckCircle2 className="h-3.5 w-3.5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-stone-900">Giao hàng tiêu chuẩn</span>
                <span className="text-xs font-medium text-stone-500">
                  · Dự kiến {standardQuote.estimatedDays || "2 - 4 ngày"}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-stone-500">
                Đơn vị vận chuyển uy tín do Mộc Chi Thảo điều phối · Kiểm tra tem chống giả khi nhận hàng
              </p>
            </div>
          </div>
          <div className="shrink-0 text-right tabular-nums">
            <div className="text-base font-bold text-[#9E3F35]">
              {standardQuote.totalFee.toLocaleString("vi-VN")} ₫
            </div>
            {standardQuote.insuranceFee > 0 && (
              <div className="text-[11px] text-stone-400">
                Gồm bảo hiểm {standardQuote.insuranceFee.toLocaleString("vi-VN")} ₫
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
