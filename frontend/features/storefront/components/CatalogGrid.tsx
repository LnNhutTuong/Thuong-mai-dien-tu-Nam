"use client";

import { ArrowDown, RotateCcw, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { useBannerWheelGlide } from "../hooks/useBannerWheelGlide";
import { useStorefrontCatalog } from "../hooks/useStorefrontCatalog";
import type { StoreCatalogFilter } from "../types";
import { CatalogFilterBar } from "./CatalogFilterBar";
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

  useBannerWheelGlide("catalog-section");

  useEffect(() => {
    if (initialCategoryCode) {
      document.getElementById("catalog-section")?.scrollIntoView({ behavior: "smooth" });
    }
  }, [initialCategoryCode]);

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

      {/* Banner full-screen riêng cho Trang Sản phẩm: ảnh trưng bày bộ sản phẩm cao cấp + hiệu ứng zoom nhẹ tinh tế */}
      <section className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#2B0907] text-amber-50">
        <img
          src="/images/shop-banner.jpg"
          alt="Viên nang Beta-Glucan và dược liệu Nấm Vân Chi Đỏ Mộc Chi Thảo"
          className="animate-ken-burns absolute inset-0 h-full w-full object-cover object-center brightness-110 contrast-[1.03] saturate-[1.08]"
        />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(43,9,7,0.34)_0%,rgba(43,9,7,0.16)_62%,rgba(20,5,4,0.32)_100%)]" />
        <div className="relative z-10 mx-auto max-w-5xl px-4 py-24 text-center sm:px-6">
          <div className="animate-hero-in space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-200/40 bg-[#2A0A07]/75 px-4 py-1.5 text-xs font-semibold text-amber-100 backdrop-blur-sm">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
              <span>GACP-WHO · Kiểm nghiệm Viện Pasteur · Tem truy xuất GS1</span>
            </div>
            <h1 className="text-4xl font-bold uppercase leading-[1.14] tracking-wide text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.78)] sm:text-5xl lg:text-6xl">
              Cửa hàng dược liệu
              <br />
              Mộc Chi Thảo
            </h1>
            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-amber-50 drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)] [text-wrap:pretty] sm:text-base">
              Khám phá trọn bộ Nấm Vân Chi Đỏ sấy lạnh 25°C, trà túi lọc thảo dược, cao chiết, viên nang Beta-Glucan và combo quà biếu sức khỏe.
            </p>
            <div className="pt-3">
              <button
                type="button"
                onClick={() =>
                  document.getElementById("catalog-section")?.scrollIntoView({ behavior: "smooth" })
                }
                className="inline-flex cursor-pointer items-center justify-center gap-2.5 rounded-full border border-amber-200/45 bg-[#B34B3C]/85 px-7 py-3.5 text-sm font-semibold uppercase leading-none tracking-wide text-amber-50 shadow-lg backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:bg-[#C45848]"
              >
                <span>Xem tất cả sản phẩm</span>
                <ArrowDown className="h-4 w-4 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <main id="catalog-section" className="mx-auto w-full max-w-[1560px] flex-1 space-y-8 px-6 py-14 sm:px-10 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200/80 pb-5">
          <div>
            <h2 className="text-2xl font-bold uppercase text-stone-900 sm:text-3xl">
              Tất cả sản phẩm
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
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-80 animate-pulse rounded-2xl border border-stone-200 bg-white" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
            Không tìm thấy sản phẩm nào khớp với bộ lọc hiện tại.
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
