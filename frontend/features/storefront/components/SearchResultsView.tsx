"use client";

import { ArrowLeft, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert } from "@/shared/ui/Alert";
import { useStorefrontCatalog } from "../hooks/useStorefrontCatalog";
import type { StoreCatalogFilter } from "../types";
import { ProductCard } from "./ProductCard";
import { StoreFooter } from "./StoreFooter";
import { StoreHeader } from "./StoreHeader";

export interface SearchResultsViewProps {
  query: string;
}

export function SearchResultsView({ query }: SearchResultsViewProps) {
  const router = useRouter();
  const trimmed = query.trim();

  const filter: StoreCatalogFilter = {
    categoryCode: "",
    uses: "",
    certification: "",
    weightGrams: null,
    minPrice: null,
    maxPrice: null,
    inStockOnly: false,
    search: trimmed,
  };

  const { products, loading, error } = useStorefrontCatalog(filter);

  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <StoreHeader search={trimmed} />

      <main className="mx-auto w-full max-w-[1560px] flex-1 space-y-8 px-6 py-12 sm:px-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200/80 pb-5">
          <div className="space-y-1.5">
            <Link
              href="/shop"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-mushroom hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Quay lại trang cửa hàng
            </Link>
            <h1 className="flex items-center gap-2.5 font-serif text-2xl font-bold text-stone-900 sm:text-3xl">
              <Search className="h-6 w-6 text-mushroom" />
              {trimmed ? (
                <span>
                  Kết quả tìm kiếm cho: <span className="text-mushroom">“{trimmed}”</span>
                </span>
              ) : (
                <span>Tất cả sản phẩm</span>
              )}
            </h1>
            {!loading && (
              <p className="text-sm text-stone-600">
                Tìm thấy <span className="font-semibold text-stone-900">{products.length}</span> sản phẩm phù hợp
              </p>
            )}
          </div>

          {trimmed && (
            <button
              type="button"
              onClick={() => router.push("/shop")}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-800 transition-colors hover:border-mushroom hover:text-mushroom"
            >
              <X className="h-3.5 w-3.5" /> Xóa tìm kiếm
            </button>
          )}
        </div>

        {error && <Alert message={error} />}

        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-80 animate-pulse rounded-2xl border border-stone-200 bg-white" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-12 text-center">
            <p className="text-base font-medium text-stone-800">
              Không tìm thấy sản phẩm nào khớp với từ khóa “{trimmed}”.
            </p>
            <p className="text-sm text-stone-500">
              Thử tìm với từ khóa khác như “vân chi”, “trà”, “cao chiết”, “viên nang” hoặc “combo”.
            </p>
            <div>
              <Link
                href="/shop"
                className="inline-flex items-center gap-2 rounded-full bg-mushroom px-5 py-2.5 text-xs font-semibold text-amber-50 transition-colors hover:bg-mushroom-dark"
              >
                Xem toàn bộ sản phẩm
              </Link>
            </div>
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
