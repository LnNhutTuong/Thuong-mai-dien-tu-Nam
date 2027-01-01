"use client";

import { ChevronDown, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { fetchWardsByProvinceName, stripVietnameseAccents } from "@/shared/vietnamProvinces";

export interface WardSelectorProps {
  province: string;
  value: string;
  onChange: (ward: string) => void;
  hasError?: boolean;
  placeholder?: string;
}

export function WardSelector({
  province,
  value,
  onChange,
  hasError = false,
  placeholder = "Chọn Phường / Xã / Đặc khu...",
}: WardSelectorProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [wards, setWards] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const dropRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onOutside(e: MouseEvent) {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  useEffect(() => {
    let active = true;
    if (!province.trim()) {
      setWards([]);
      return;
    }
    setLoading(true);
    void fetchWardsByProvinceName(province).then((list) => {
      if (active) {
        setWards(list);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [province]);

  const filtered = useMemo(() => {
    const q = stripVietnameseAccents(query);
    if (!q) return wards;
    return wards.filter((w) => stripVietnameseAccents(w).includes(q));
  }, [wards, query]);

  return (
    <div ref={dropRef} className="relative">
      <button
        type="button"
        onClick={() => {
          if (province.trim()) setOpen((o) => !o);
        }}
        disabled={!province.trim()}
        className={`flex w-full items-center justify-between rounded-xl border bg-white px-3.5 py-2.5 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:bg-stone-50 disabled:text-stone-400 ${
          hasError
            ? "border-red-400"
            : open
              ? "border-[#9E3F35]"
              : "cursor-pointer border-stone-200 hover:border-stone-300"
        }`}
      >
        <span className={value ? "text-stone-900" : "text-stone-400"}>
          {!province.trim()
            ? "Chọn Tỉnh/Thành trước..."
            : value || placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-stone-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xl">
          <div className="relative border-b border-stone-100 p-2">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm phường / xã / đặc khu..."
              className="w-full rounded-lg border border-stone-200 bg-stone-50 py-1.5 pl-8 pr-3 text-xs text-stone-900 focus:border-[#9E3F35] focus:bg-white focus:outline-none"
            />
          </div>

          <ul className="max-h-56 overflow-y-auto py-1">
            {loading ? (
              <li className="px-3.5 py-3 text-center text-xs text-stone-500">
                Đang tải danh sách phường/xã...
              </li>
            ) : filtered.length === 0 ? (
              <li className="px-3.5 py-2.5 text-center text-xs text-stone-500">
                {query.trim()
                  ? "Không có trong danh sách"
                  : "Chưa có dữ liệu phường/xã"}
              </li>
            ) : (
              filtered.map((w) => {
                const selected = value === w;
                return (
                  <li key={w}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(w);
                        setOpen(false);
                        setQuery("");
                      }}
                      className={`flex w-full cursor-pointer px-3.5 py-2 text-left text-xs transition-colors ${
                        selected
                          ? "bg-[#9E3F35]/10 font-semibold text-[#9E3F35]"
                          : "text-stone-800 hover:bg-stone-50"
                      }`}
                    >
                      {w}
                    </button>
                  </li>
                );
              })
            )}
            {query.trim().length >= 2 &&
              !filtered.some((w) => stripVietnameseAccents(w) === stripVietnameseAccents(query)) && (
                <li className="border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => {
                      onChange(query.trim());
                      setOpen(false);
                      setQuery("");
                    }}
                    className="flex w-full cursor-pointer items-center px-3.5 py-2 text-left text-xs font-medium text-[#9E3F35] hover:bg-[#FDF3F0]"
                  >
                    Dùng: &ldquo;{query.trim()}&rdquo;
                  </button>
                </li>
              )}
          </ul>
        </div>
      )}
    </div>
  );
}
