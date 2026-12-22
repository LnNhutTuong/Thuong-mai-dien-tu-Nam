"use client";

import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { useStorefrontCatalog } from "../hooks/useStorefrontCatalog";
import type { StoreCatalogFilter } from "../types";
import { CatalogFilterBar } from "./CatalogFilterBar";
import { HeroBannerCarousel } from "./HeroBannerCarousel";
import { ProductCard } from "./ProductCard";
import { StoreFooter } from "./StoreFooter";
import { StoreHeader } from "./StoreHeader";

const INITIAL_FILTER: StoreCatalogFilter = {
  categoryCode: "",
  uses: "",
  certification: "",
  weightGrams: null,
  minPrice: null,
  maxPrice: null,
  inStockOnly: false,
  search: "",
};

export interface CatalogGridProps {
  initialCategoryCode?: string;
}

export function CatalogGrid({ initialCategoryCode = "" }: CatalogGridProps) {
  const [filter, setFilter] = useState<StoreCatalogFilter>({
    ...INITIAL_FILTER,
    categoryCode: initialCategoryCode,
  });
  const [showFilters, setShowFilters] = useState(false);

  const { categories, products, loading, error } = useStorefrontCatalog(filter);

  const detailedFilterCount = [
    filter.certification !== "",
    filter.weightGrams !== null,
    filter.uses.trim() !== "",
    filter.minPrice !== null,
    filter.maxPrice !== null,
    filter.inStockOnly,
  ].filter(Boolean).length;

  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <StoreHeader
        transparentOverHero
        search={filter.search}
        onSearchSubmit={(search) => setFilter((prev) => ({ ...prev, search }))}
      />

      <HeroBannerCarousel />

      <main id="catalog-section" className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-14 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200/80 pb-5">
          <div>
            <h2 className="font-serif text-2xl font-bold text-stone-900 sm:text-3xl">
              Sản phẩm nổi bật
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              Chọn danh mục hoặc bấm vào từng sản phẩm để xem quy cách và đặt mua
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
              detailedFilterCount > 0 || showFilters
                ? "border-mushroom bg-mushroom-soft/60 text-mushroom"
                : "border-stone-300 bg-white text-stone-800 hover:border-mushroom hover:text-mushroom"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {showFilters ? "Thu gọn bộ lọc" : "Lọc chi tiết"}
            {detailedFilterCount > 0 && (
              <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-mushroom px-1 text-[10px] font-bold text-amber-50">
                {detailedFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Dải danh mục tinh gọn 1 hàng */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter((prev) => ({ ...prev, categoryCode: "" }))}
            className={`rounded-full px-4 py-2 text-xs font-medium transition-colors ${
              filter.categoryCode === ""
                ? "bg-mushroom text-amber-50 shadow-sm"
                : "border border-stone-200 bg-white text-stone-700 hover:border-mushroom hover:text-mushroom"
            }`}
          >
            Tất cả
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilter((prev) => ({ ...prev, categoryCode: c.code }))}
              className={`rounded-full px-4 py-2 text-xs font-medium transition-colors ${
                filter.categoryCode === c.code
                  ? "bg-mushroom text-amber-50 shadow-sm"
                  : "border border-stone-200 bg-white text-stone-700 hover:border-mushroom hover:text-mushroom"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        {showFilters && (
          <CatalogFilterBar
            categories={categories}
            filter={filter}
            onApply={(next) => {
              setFilter(next);
              setShowFilters(false);
            }}
            onReset={() => {
              setFilter(INITIAL_FILTER);
              setShowFilters(false);
            }}
          />
        )}

        {(detailedFilterCount > 0 || filter.categoryCode !== "") && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-white px-4 py-2.5 text-xs text-stone-700">
            <span>
              Đang hiển thị <span className="font-semibold text-stone-900">{products.length}</span> sản phẩm theo bộ lọc đã chọn
            </span>
            <button
              type="button"
              onClick={() => setFilter(INITIAL_FILTER)}
              className="inline-flex items-center gap-1 font-semibold text-mushroom hover:underline"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Đặt lại bộ lọc
            </button>
          </div>
        )}

        {error && <Alert message={error} />}

        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-80 animate-pulse rounded-2xl border border-stone-200 bg-white" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
            Không tìm thấy sản phẩm nào khớp với bộ lọc hiện tại.
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </main>

      <StoreFooter />
    </div>
  );
}
