"use client";

import { Check, ShieldCheck, ShoppingBag, Zap } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { resolveProductImage } from "../productImage";
import type { StoreProduct } from "../types";

const formatVnd = (n: number) => `${n.toLocaleString("vi-VN")} ₫`;

export interface ProductCardProps {
  product: StoreProduct;
}

export function ProductCard({ product }: ProductCardProps) {
  const [justAdded, setJustAdded] = useState(false);

  const firstVariant = product.variants[0];
  const minPrice = product.variants.length
    ? Math.min(...product.variants.map((v) => v.retailPrice))
    : null;
  const imgSrc = resolveProductImage(product);

  function handleBuyNow() {
    if (!firstVariant) return;
    window.dispatchEvent(
      new CustomEvent("mct-cart-add", {
        detail: { variantId: firstVariant.id, quantity: 1, buyNow: true },
      }),
    );
  }

  function handleQuickAdd() {
    if (!firstVariant) return;
    window.dispatchEvent(
      new CustomEvent("mct-cart-add", {
        detail: { variantId: firstVariant.id, quantity: 1, openDrawer: false },
      }),
    );
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1400);
  }

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200/80 bg-white transition-all duration-200 hover:-translate-y-1 hover:border-[#9E3F35]/40 hover:shadow-lg">
      <div className="relative h-64 overflow-hidden bg-cream-deep sm:h-72">
        <Link href={`/shop/products/${product.slug}`} className="block h-full w-full">
          <img
            src={imgSrc}
            alt={product.name}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
          {product.certifications[0] && (
            <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-cream/95 px-2.5 py-1 text-[11px] font-medium text-stone-800 backdrop-blur-sm">
              <ShieldCheck className="h-3 w-3 text-mushroom" /> {product.certifications[0]}
            </span>
          )}
          {product.isCombo && (
            <span className="absolute right-3 top-3 rounded-full bg-[#9E3F35] px-2.5 py-1 text-[11px] font-medium text-white">
              Combo
            </span>
          )}
        </Link>

        {/* Thanh nổi Mua ngay / Thêm vào giỏ — tách hẳn ngoài thẻ Link để không nhảy trang */}
        <div className="absolute inset-x-3 bottom-3 z-10 flex translate-y-3 items-center gap-2 opacity-0 transition-all duration-300 ease-out group-hover:translate-y-0 group-hover:opacity-100">
          {firstVariant ? (
            <button
              type="button"
              onClick={handleBuyNow}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#9E3F35] px-3 py-2 text-xs font-semibold text-white shadow-md transition-colors hover:bg-[#823229]"
            >
              <Zap className="h-3.5 w-3.5" /> Mua ngay
            </button>
          ) : (
            <Link
              href={`/shop/products/${product.slug}`}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#9E3F35] px-3 py-2 text-xs font-semibold text-white shadow-md"
            >
              <Zap className="h-3.5 w-3.5" /> Xem chi tiết
            </Link>
          )}
          {firstVariant && (
            <button
              type="button"
              onClick={handleQuickAdd}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-white/95 px-3 py-2 text-xs font-semibold text-stone-900 shadow-lg backdrop-blur-sm transition-colors hover:bg-amber-50 hover:text-mushroom"
            >
              {justAdded ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" /> Đã thêm
                </>
              ) : (
                <>
                  <ShoppingBag className="h-3.5 w-3.5 text-mushroom" /> Thêm vào giỏ
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <Link href={`/shop/products/${product.slug}`} className="flex flex-1 flex-col justify-between p-5">
        <div className="space-y-1.5">
          <h3 className="line-clamp-2 font-serif text-lg font-semibold leading-snug text-stone-900 [text-wrap:balance] group-hover:text-[#9E3F35]">
            {product.name}
          </h3>
          {product.shortDesc && (
            <p className="line-clamp-2 text-sm leading-relaxed text-stone-600 [text-wrap:pretty]">{product.shortDesc}</p>
          )}
        </div>

        <div className="mt-4 flex items-baseline justify-between gap-2 border-t border-stone-100 pt-3.5">
          <div>
            {minPrice !== null ? (
              <div className="flex items-baseline gap-2 tabular-nums">
                <span className="text-lg font-bold text-[#9E3F35]">{formatVnd(minPrice)}</span>
                {firstVariant?.compareAtPrice && (
                  <span className="text-xs text-stone-600 line-through">
                    {formatVnd(firstVariant.compareAtPrice)}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-xs text-stone-600">Liên hệ báo giá</span>
            )}
          </div>
          <span className="text-xs font-medium text-stone-500 tabular-nums">
            {product.variants.length} quy cách
          </span>
        </div>
      </Link>
    </article>
  );
}
