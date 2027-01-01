"use client";

import { Building2, ChevronDown, MapPin, Search, User } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CheckoutAddressErrors, CheckoutAddressForm } from "../types";
import { WardSelector } from "@/shared/ui/WardSelector";
import { stripVietnameseAccents, VIETNAM_PROVINCES_34 } from "@/shared/vietnamProvinces";

export interface CheckoutAddressStepProps {
  address: CheckoutAddressForm;
  errors: CheckoutAddressErrors;
  onChange: <K extends keyof CheckoutAddressForm>(key: K, value: CheckoutAddressForm[K]) => void;
}

export function CheckoutAddressStep({ address, errors, onChange }: CheckoutAddressStepProps) {
  const [provinceOpen, setProvinceOpen] = useState(false);
  const [provinceQuery, setProvinceQuery] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setProvinceOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const filteredProvinces = useMemo(() => {
    const q = stripVietnameseAccents(provinceQuery);
    if (!q) return VIETNAM_PROVINCES_34;
    return VIETNAM_PROVINCES_34.filter((p) => {
      const hay = stripVietnameseAccents(`${p.name} ${p.mergedNote ?? ""}`);
      return hay.includes(q);
    });
  }, [provinceQuery]);

  const inputCls = (hasError?: string) =>
    `w-full rounded-xl border px-3.5 py-2.5 text-sm text-stone-900 bg-white transition-colors focus:outline-none ${
      hasError
        ? "border-red-400 focus:border-red-500"
        : "border-stone-200 focus:border-[#9E3F35]"
    }`;

  return (
    <section className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-stone-100 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#9E3F35]/10 text-[#9E3F35]">
            <MapPin className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-bold text-stone-900">1. Thông tin người nhận &amp; Địa chỉ</h2>
            <p className="text-xs text-stone-500">
              Chọn Tỉnh/Thành phố (34 tỉnh thành mới) và địa chỉ nhận hàng cụ thể
            </p>
          </div>
        </div>
      </div>

      {/* Đối tượng mua hàng thân thiện */}
      <div className="mb-4 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onChange("channel", "b2c")}
          className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
            address.channel === "b2c"
              ? "border-[#9E3F35] bg-[#9E3F35]/8 text-[#9E3F35]"
              : "border-stone-200 text-stone-600 hover:bg-stone-50"
          }`}
        >
          <User className="h-4 w-4" /> Mua lẻ cá nhân
        </button>
        <button
          type="button"
          onClick={() => onChange("channel", "b2b")}
          className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
            address.channel === "b2b"
              ? "border-[#9E3F35] bg-[#9E3F35]/8 text-[#9E3F35]"
              : "border-stone-200 text-stone-600 hover:bg-stone-50"
          }`}
        >
          <Building2 className="h-4 w-4" /> Khách sỉ / Đại lý / Nhà thuốc
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-stone-700">
            Họ tên người nhận <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={address.customerName}
            onChange={(e) => onChange("customerName", e.target.value)}
            placeholder="Ví dụ: Nguyễn Văn An"
            className={inputCls(errors.customerName)}
          />
          {errors.customerName && <p className="mt-1 text-xs text-red-600">{errors.customerName}</p>}
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-stone-700">
            Số điện thoại <span className="text-red-500">*</span>
          </label>
          <input
            type="tel"
            value={address.customerPhone}
            onChange={(e) => onChange("customerPhone", e.target.value)}
            placeholder="Ví dụ: 0909123456"
            className={inputCls(errors.customerPhone)}
          />
          {errors.customerPhone && <p className="mt-1 text-xs text-red-600">{errors.customerPhone}</p>}
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-stone-700">
            Email nhận thông báo đơn hàng (không bắt buộc)
          </label>
          <input
            type="email"
            value={address.customerEmail}
            onChange={(e) => onChange("customerEmail", e.target.value)}
            placeholder="khachhang@email.com"
            className={inputCls(errors.customerEmail)}
          />
          {errors.customerEmail && <p className="mt-1 text-xs text-red-600">{errors.customerEmail}</p>}
        </div>

        {/* Dropdown sổ xuống có tìm kiếm cho 34 Tỉnh / Thành phố mới (mô hình 2 cấp) */}
        <div ref={dropdownRef} className="relative">
          <label className="mb-1 block text-xs font-semibold text-stone-700">
            Tỉnh / Thành phố <span className="text-red-500">*</span>
          </label>
          <button
            type="button"
            onClick={() => setProvinceOpen((o) => !o)}
            className={`flex w-full cursor-pointer items-center justify-between rounded-xl border bg-white px-3.5 py-2.5 text-left text-sm transition-colors ${
              errors.province
                ? "border-red-400"
                : provinceOpen
                  ? "border-[#9E3F35]"
                  : "border-stone-200 hover:border-stone-300"
            }`}
          >
            <span className={address.province ? "text-stone-900" : "text-stone-400"}>
              {address.province || "Chọn Tỉnh / Thành phố..."}
            </span>
            <ChevronDown
              className={`h-4 w-4 text-stone-400 transition-transform ${provinceOpen ? "rotate-180" : ""}`}
            />
          </button>

          {provinceOpen && (
            <div className="absolute left-0 right-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xl">
              <div className="relative border-b border-stone-100 p-2">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  autoFocus
                  value={provinceQuery}
                  onChange={(e) => setProvinceQuery(e.target.value)}
                  placeholder="Tìm tỉnh/thành (gõ tên mới hoặc cũ)..."
                  className="w-full rounded-lg border border-stone-200 bg-stone-50 py-1.5 pl-8 pr-3 text-xs text-stone-900 focus:border-[#9E3F35] focus:bg-white focus:outline-none"
                />
              </div>
              <ul className="max-h-60 overflow-y-auto py-1">
                {filteredProvinces.length === 0 ? (
                  <li className="px-3.5 py-3 text-center text-xs text-stone-500">
                    Không tìm thấy tỉnh/thành phù hợp
                  </li>
                ) : (
                  filteredProvinces.map((p) => {
                    const selected = address.province === p.name;
                    return (
                      <li key={p.name}>
                        <button
                          type="button"
                          onClick={() => {
                            onChange("province", p.name);
                            onChange("ward", "");
                            setProvinceOpen(false);
                            setProvinceQuery("");
                          }}
                          className={`flex w-full cursor-pointer flex-col px-3.5 py-2 text-left transition-colors ${
                            selected
                              ? "bg-[#9E3F35]/10 text-[#9E3F35]"
                              : "text-stone-800 hover:bg-stone-50"
                          }`}
                        >
                          <span className="text-sm font-medium">{p.name}</span>
                          {p.mergedNote && (
                            <span className="text-[11px] text-stone-500">
                              Gồm khu vực: {p.mergedNote}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>
          )}
          {errors.province && <p className="mt-1 text-xs text-red-600">{errors.province}</p>}
        </div>

        {/* Phường / Xã / Đặc khu (cấp 2 theo hành chính mới) */}
        <div>
          <label className="mb-1 block text-xs font-semibold text-stone-700">
            Phường / Xã / Đặc khu <span className="text-red-500">*</span>
          </label>
          <WardSelector
            province={address.province}
            value={address.ward}
            onChange={(w) => onChange("ward", w)}
            hasError={Boolean(errors.ward)}
          />
          {errors.ward && <p className="mt-1 text-xs text-red-600">{errors.ward}</p>}
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-stone-700">
            Số nhà, tên đường / ấp / tổ <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={address.streetAddress}
            onChange={(e) => onChange("streetAddress", e.target.value)}
            placeholder="Ví dụ: Số 123 Đường 30/4"
            className={inputCls(errors.streetAddress)}
          />
          {errors.streetAddress && (
            <p className="mt-1 text-xs text-red-600">{errors.streetAddress}</p>
          )}
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-stone-700">Ghi chú cho người giao hàng</label>
          <textarea
            rows={2}
            value={address.note}
            onChange={(e) => onChange("note", e.target.value)}
            placeholder="Ví dụ: Giao giờ hành chính, gọi điện trước khi giao..."
            className={inputCls()}
          />
        </div>
      </div>
    </section>
  );
}
