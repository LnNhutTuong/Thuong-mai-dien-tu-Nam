"use client";

import { RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/Button";
import type { StoreCatalogFilter, StoreCategory } from "../types";

const CERT_OPTIONS = ["GACP-WHO", "Pasteur", "AI Sạch mốc"] as const;
const WEIGHT_OPTIONS = [
  { label: "Tất cả khối lượng", value: "" },
  { label: "50g", value: "50" },
  { label: "90g (Trà 30 túi)", value: "90" },
  { label: "100g", value: "100" },
  { label: "120g (60 viên)", value: "120" },
  { label: "250g", value: "250" },
] as const;

export interface CatalogFilterBarProps {
  categories: StoreCategory[];
  filter: StoreCatalogFilter;
  onApply: (next: StoreCatalogFilter) => void;
  onReset: () => void;
}

export function CatalogFilterBar({ categories, filter, onApply, onReset }: CatalogFilterBarProps) {
  const [draft, setDraft] = useState<StoreCatalogFilter>(filter);

  useEffect(() => {
    setDraft(filter);
  }, [filter]);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onApply(draft);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm"
    >
      <div className="flex items-center justify-between border-b border-stone-100 pb-3">
        <div className="flex items-center gap-2 font-serif text-base font-semibold text-stone-900">
          <SlidersHorizontal className="h-4 w-4 text-mushroom" />
          <span>Bộ lọc sản phẩm</span>
        </div>
        <Button type="button" size="sm" variant="ghost" onClick={onReset} className="text-stone-600 hover:text-mushroom">
          <RotateCcw className="h-3.5 w-3.5" /> Đặt lại
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold uppercase tracking-wide text-stone-600">
            Danh mục
          </label>
          <select
            aria-label="Danh mục sản phẩm"
            value={draft.categoryCode}
            onChange={(e) => setDraft((prev) => ({ ...prev, categoryCode: e.target.value }))}
            className="h-9 w-full rounded-lg border border-stone-200 bg-cream/60 px-3 text-sm text-stone-900 focus:border-mushroom focus:outline-none"
          >
            <option value="">Tất cả danh mục</option>
            {categories.map((c) => (
              <option key={c.id} value={c.code}>
                {c.name} ({c.productCount})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold uppercase tracking-wide text-stone-600">
            Chứng nhận
          </label>
          <select
            aria-label="Chứng nhận"
            value={draft.certification}
            onChange={(e) => setDraft((prev) => ({ ...prev, certification: e.target.value }))}
            className="h-9 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm text-stone-900 focus:border-mushroom focus:outline-none"
          >
            <option value="">Tất cả chứng nhận</option>
            {CERT_OPTIONS.map((cert) => (
              <option key={cert} value={cert}>
                {cert}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold uppercase tracking-wide text-stone-600">
            Khối lượng
          </label>
          <select
            aria-label="Khối lượng"
            value={draft.weightGrams === null ? "" : String(draft.weightGrams)}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                weightGrams: e.target.value ? Number(e.target.value) : null,
              }))
            }
            className="h-9 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm text-stone-900 focus:border-mushroom focus:outline-none"
          >
            {WEIGHT_OPTIONS.map((opt) => (
              <option key={opt.label} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold uppercase tracking-wide text-stone-600">
            Công dụng
          </label>
          <input
            type="text"
            placeholder="Vd: đề kháng, thanh nhiệt..."
            value={draft.uses}
            onChange={(e) => setDraft((prev) => ({ ...prev, uses: e.target.value }))}
            className="h-9 w-full rounded-lg border border-stone-200 px-3 text-sm text-stone-900 focus:border-mushroom focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold uppercase tracking-wide text-stone-600">
            Khoảng giá (VNĐ)
          </label>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              placeholder="Từ"
              value={draft.minPrice ?? ""}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  minPrice: e.target.value ? Number(e.target.value) : null,
                }))
              }
              className="h-9 w-full rounded-lg border border-stone-200 px-2.5 text-xs text-stone-900 focus:border-mushroom focus:outline-none"
            />
            <input
              type="number"
              min={0}
              placeholder="Đến"
              value={draft.maxPrice ?? ""}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  maxPrice: e.target.value ? Number(e.target.value) : null,
                }))
              }
              className="h-9 w-full rounded-lg border border-stone-200 px-2.5 text-xs text-stone-900 focus:border-mushroom focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-stone-200/80 bg-cream/70 px-3 py-2 text-xs font-medium text-stone-800">
          <input
            type="checkbox"
            checked={draft.inStockOnly}
            onChange={(e) => setDraft((prev) => ({ ...prev, inStockOnly: e.target.checked }))}
            className="accent-mushroom"
          />
          <span>Chỉ hiện sản phẩm còn hàng</span>
        </label>

        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={onReset} className="text-stone-600 hover:text-mushroom">
            <RotateCcw className="h-3.5 w-3.5" /> Xóa bộ lọc
          </Button>
          <Button type="submit" size="sm" className="rounded-full bg-mushroom px-5 text-amber-50 hover:bg-mushroom-dark">
            <Search className="h-3.5 w-3.5" /> Áp dụng bộ lọc
          </Button>
        </div>
      </div>
    </form>
  );
}
