"use client";

import { CheckCircle2, CreditCard } from "lucide-react";
import type { ReactNode } from "react";
import type { PaymentMethod } from "../types";

export interface PaymentMethodStepProps {
  selected: PaymentMethod;
  onSelect: (method: PaymentMethod) => void;
}

function PaymentBrandBadge({ method }: { method: PaymentMethod }): ReactNode {
  if (method === "vietqr") {
    return (
      <span className="flex h-10 w-12 shrink-0 items-center justify-center rounded-xl border border-red-200/80 bg-white shadow-2xs">
        <svg viewBox="0 0 48 32" className="h-7 w-10" aria-hidden="true">
          <rect x="2" y="3" width="44" height="26" rx="5" fill="#FFF5F5" />
          <path d="M8 9h5v5H8zM9.5 10.5v2h2v-2z" fill="#D71920" />
          <path d="M8 18h5v5H8zM9.5 19.5v2h2v-2z" fill="#0B3B8C" />
          <text
            x="16"
            y="16"
            fontSize="8.5"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
            fill="#D71920"
          >
            Viet
          </text>
          <text
            x="33"
            y="16"
            fontSize="8.5"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
            fill="#0B3B8C"
          >
            QR
          </text>
          <text
            x="16"
            y="24"
            fontSize="6"
            fontWeight="700"
            fontFamily="system-ui, sans-serif"
            fill="#0284C7"
          >
            NAPAS 247
          </text>
        </svg>
      </span>
    );
  }

  if (method === "vnpay") {
    return (
      <span className="flex h-10 w-12 shrink-0 items-center justify-center rounded-xl border border-blue-200/80 bg-white shadow-2xs">
        <svg viewBox="0 0 48 32" className="h-7 w-10" aria-hidden="true">
          <rect x="2" y="3" width="44" height="26" rx="5" fill="#EFF6FF" />
          <text
            x="7"
            y="20"
            fontSize="10.5"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
            fill="#ED1C24"
          >
            VN
          </text>
          <text
            x="22.5"
            y="20"
            fontSize="10.5"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
            fill="#005BAA"
          >
            PAY
          </text>
        </svg>
      </span>
    );
  }

  if (method === "momo") {
    return (
      <span className="flex h-10 w-12 shrink-0 items-center justify-center rounded-xl bg-[#A50064] shadow-2xs">
        <svg viewBox="0 0 48 32" className="h-7 w-11" aria-hidden="true">
          <text
            x="24"
            y="20"
            textAnchor="middle"
            fontSize="11"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
            fill="#FFFFFF"
          >
            MoMo
          </text>
        </svg>
      </span>
    );
  }

  return (
    <span className="flex h-10 w-12 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 shadow-2xs">
      <svg viewBox="0 0 48 32" className="h-7 w-10" aria-hidden="true">
        <rect x="5" y="6" width="38" height="20" rx="4" fill="#15803D" />
        <circle cx="11" cy="16" r="2.2" fill="#BBF7D0" />
        <circle cx="37" cy="16" r="2.2" fill="#BBF7D0" />
        <text
          x="24"
          y="19.5"
          textAnchor="middle"
          fontSize="9.5"
          fontWeight="800"
          fontFamily="system-ui, sans-serif"
          fill="#FFFFFF"
        >
          COD
        </text>
      </svg>
    </span>
  );
}

const METHODS: {
  id: PaymentMethod;
  title: string;
  subtitle: string;
  badge?: string;
}[] = [
  {
    id: "vietqr",
    title: "Chuyển khoản nhanh VietQR 24/7",
    subtitle: "Quét mã QR bằng mọi app ngân hàng · Xác nhận tự động trong vài giây",
    badge: "Khuyên dùng",
  },
  {
    id: "vnpay",
    title: "Thanh toán qua VNPay",
    subtitle: "Hỗ trợ thẻ ATM nội địa, thẻ Visa/Mastercard và VNPAY-QR",
  },
  {
    id: "momo",
    title: "Ví điện tử MoMo",
    subtitle: "Thanh toán nhanh một chạm qua ứng dụng MoMo",
  },
  {
    id: "cod",
    title: "Thanh toán khi nhận hàng (COD)",
    subtitle: "Nhận hàng, kiểm tra tem chống giả QR rồi mới trả tiền mặt",
  },
];

export function PaymentMethodStep({ selected, onSelect }: PaymentMethodStepProps) {
  return (
    <section className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs sm:p-6">
      <div className="mb-4 flex items-center gap-2.5 border-b border-stone-100 pb-3">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#9E3F35]/10 text-[#9E3F35]">
          <CreditCard className="h-4 w-4" />
        </span>
        <div>
          <h2 className="text-base font-bold text-stone-900">3. Hình thức thanh toán</h2>
          <p className="text-xs text-stone-500">Bảo mật an toàn &amp; xác nhận đơn hàng tức thì</p>
        </div>
      </div>

      <div className="space-y-2.5">
        {METHODS.map((m) => {
          const active = selected === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelect(m.id)}
              className={`flex w-full cursor-pointer items-center gap-3.5 rounded-xl border p-3.5 text-left transition-all ${
                active
                  ? "border-[#9E3F35] bg-[#9E3F35]/5 shadow-2xs"
                  : "border-stone-200 hover:border-stone-300 hover:bg-stone-50/70"
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                  active
                    ? "border-[#9E3F35] bg-[#9E3F35] text-white"
                    : "border-stone-300 bg-white"
                }`}
              >
                {active && <CheckCircle2 className="h-3.5 w-3.5" />}
              </span>

              <PaymentBrandBadge method={m.id} />

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-stone-900">{m.title}</span>
                  {m.badge && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      {m.badge}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-stone-600">{m.subtitle}</p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
