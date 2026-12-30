"use client";

import { CheckCircle2, ChevronDown, MapPin, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { stripVietnameseAccents, VIETNAM_PROVINCES_34 } from "@/shared/vietnamProvinces";
import type { CustomerAddress, CustomerAddressFormInput } from "../types";

export interface AddressBookViewProps {
  addresses: CustomerAddress[];
  defaultName: string;
  defaultPhone: string;
  busy: boolean;
  onAdd: (input: CustomerAddressFormInput) => Promise<boolean>;
  onSetDefault: (id: number) => Promise<void>;
  onRemove: (id: number) => Promise<void>;
}

export function AddressBookView({
  addresses,
  defaultName,
  defaultPhone,
  busy,
  onAdd,
  onSetDefault,
  onRemove,
}: AddressBookViewProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [label, setLabel] = useState("Nhà riêng");
  const [recipientName, setRecipientName] = useState(defaultName);
  const [phone, setPhone] = useState(defaultPhone);
  const [province, setProvince] = useState("");
  const [ward, setWard] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [provOpen, setProvOpen] = useState(false);
  const [provQuery, setProvQuery] = useState("");
  const dropRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onOutside(e: MouseEvent) {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) {
        setProvOpen(false);
      }
    }
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const filteredProvinces = useMemo(() => {
    const q = stripVietnameseAccents(provQuery);
    if (!q) return VIETNAM_PROVINCES_34;
    return VIETNAM_PROVINCES_34.filter((p) =>
      stripVietnameseAccents(`${p.name} ${p.mergedNote ?? ""}`).includes(q),
    );
  }, [provQuery]);

  async function handleSubmit() {
    const cleanedPhone = phone.replace(/[\s.-]+/g, "");
    if (!recipientName.trim()) {
      setFormError("Vui lòng nhập họ tên người nhận");
      return;
    }
    if (!/^(03|05|07|08|09)\d{8}$/.test(cleanedPhone)) {
      setFormError(
        "Số điện thoại phải gồm 10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09 (ví dụ: 0909123456)",
      );
      return;
    }
    if (!province.trim() || ward.trim().length < 2 || streetAddress.trim().length < 3) {
      setFormError("Vui lòng chọn Tỉnh/Thành phố, nhập Phường/Xã và số nhà tên đường");
      return;
    }
    setFormError(null);
    const ok = await onAdd({
      label: label.trim() || "Nhà riêng",
      recipientName: recipientName.trim(),
      phone: phone.trim(),
      province: province.trim(),
      ward: ward.trim(),
      streetAddress: streetAddress.trim(),
      isDefault,
    });
    if (ok) {
      setFormOpen(false);
      setProvince("");
      setWard("");
      setStreetAddress("");
      setIsDefault(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Khung chính Sổ địa chỉ đồng bộ với Hồ sơ */}
      <section className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF3F0] text-[#9E3F35]">
              <MapPin className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-stone-900">Sổ địa chỉ nhận hàng</h2>
              <p className="text-xs text-stone-500">
                Địa chỉ mặc định sẽ tự động điền sẵn khi bạn đặt hàng
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setRecipientName(defaultName);
              setPhone(defaultPhone);
              setFormOpen((v) => !v);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#9E3F35] px-4 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#823229]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{formOpen ? "Đóng biểu mẫu" : "Thêm địa chỉ mới"}</span>
          </button>
        </div>

        {formOpen && (
          <div className="mt-5 space-y-4 rounded-2xl border border-[#E7D3C9] bg-[#FCF9F6] p-4 sm:p-5">
            <h3 className="text-sm font-bold text-stone-900">Thêm địa chỉ nhận hàng mới</h3>
            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-stone-700">Nhãn địa chỉ</label>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Nhà riêng / Văn phòng / Nhà thuốc"
                  className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#9E3F35] focus:ring-2 focus:ring-[#9E3F35]/10 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-stone-700">Họ tên người nhận</label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#9E3F35] focus:ring-2 focus:ring-[#9E3F35]/10 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-stone-700">Số điện thoại</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#9E3F35] focus:ring-2 focus:ring-[#9E3F35]/10 focus:outline-none"
                />
              </div>
              <div ref={dropRef} className="relative">
                <label className="mb-1.5 block text-xs font-semibold text-stone-700">Tỉnh / Thành phố</label>
                <button
                  type="button"
                  onClick={() => setProvOpen((o) => !o)}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-left text-sm"
                >
                  <span className={province ? "text-stone-900" : "text-stone-400"}>
                    {province || "Chọn trong 34 Tỉnh/Thành mới..."}
                  </span>
                  <ChevronDown className="h-4 w-4 text-stone-400" />
                </button>
                {provOpen && (
                  <div className="absolute left-0 right-0 z-30 mt-1 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xl">
                    <div className="relative border-b border-stone-100 p-2">
                      <Search className="pointer-events-none absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                      <input
                        type="text"
                        autoFocus
                        value={provQuery}
                        onChange={(e) => setProvQuery(e.target.value)}
                        placeholder="Tìm tỉnh/thành..."
                        className="w-full rounded-lg border border-stone-200 bg-stone-50 py-1.5 pl-8 pr-2 text-xs focus:border-[#9E3F35] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <ul className="max-h-52 overflow-y-auto py-1">
                      {filteredProvinces.map((p) => (
                        <li key={p.name}>
                          <button
                            type="button"
                            onClick={() => {
                              setProvince(p.name);
                              setProvOpen(false);
                              setProvQuery("");
                            }}
                            className="flex w-full cursor-pointer flex-col px-3 py-1.5 text-left text-xs hover:bg-stone-50"
                          >
                            <span className="font-medium text-stone-900">{p.name}</span>
                            {p.mergedNote && (
                              <span className="text-[10px] text-stone-500">Gồm: {p.mergedNote}</span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                  Phường / Xã / Đặc khu
                </label>
                <input
                  type="text"
                  value={ward}
                  onChange={(e) => setWard(e.target.value)}
                  placeholder="Phường Ninh Kiều..."
                  className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#9E3F35] focus:ring-2 focus:ring-[#9E3F35]/10 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                  Số nhà, tên đường / ấp
                </label>
                <input
                  type="text"
                  value={streetAddress}
                  onChange={(e) => setStreetAddress(e.target.value)}
                  placeholder="123 Đường 30/4"
                  className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#9E3F35] focus:ring-2 focus:ring-[#9E3F35]/10 focus:outline-none"
                />
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-stone-700">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="h-4 w-4 accent-[#9E3F35]"
              />
              Đặt làm địa chỉ nhận hàng mặc định
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="cursor-pointer rounded-xl border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSubmit()}
                className="cursor-pointer rounded-xl bg-[#9E3F35] px-5 py-2 text-xs font-semibold text-white hover:bg-[#823229] disabled:opacity-60"
              >
                Lưu địa chỉ
              </button>
            </div>
          </div>
        )}

        {/* Danh sách địa chỉ dạng hàng ngang thoáng, rõ phân cấp */}
        <div className="mt-5">
          {addresses.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50/50 px-6 py-10 text-center text-xs text-stone-500">
              Chưa có địa chỉ nào được lưu. Bấm &ldquo;Thêm địa chỉ mới&rdquo; để thanh toán nhanh hơn!
            </div>
          ) : (
            <ul className="space-y-3">
              {addresses.map((addr) => {
                const fullAddress = [addr.streetAddress, addr.ward, addr.province]
                  .filter((part) => part && part.trim().length > 0)
                  .join(", ");

                return (
                  <li
                    key={addr.id}
                    className={`flex flex-col justify-between gap-4 rounded-xl border p-4 transition-colors sm:flex-row sm:items-center ${
                      addr.isDefault
                        ? "border-[#E5C9BE] border-l-4 border-l-[#9E3F35] bg-[#FDF8F4]"
                        : "border-stone-200/80 bg-white hover:border-stone-300"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-stone-900">
                          {addr.recipientName}
                        </span>
                        <span className="text-stone-300">|</span>
                        <span className="text-sm font-medium text-stone-600 tabular-nums">
                          {addr.phone}
                        </span>
                        {addr.label && (
                          <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600">
                            {addr.label}
                          </span>
                        )}
                        {addr.isDefault && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
                            <CheckCircle2 className="h-3 w-3" /> Mặc định
                          </span>
                        )}
                      </div>

                      {fullAddress && (
                        <p className="text-xs leading-relaxed text-stone-600">{fullAddress}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                      {!addr.isDefault && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onSetDefault(addr.id)}
                          className="cursor-pointer rounded-lg border border-[#9E3F35]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#9E3F35] transition-colors hover:bg-[#FDF3F0] disabled:opacity-50"
                        >
                          Đặt mặc định
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onRemove(addr.id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-500 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Xóa</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
