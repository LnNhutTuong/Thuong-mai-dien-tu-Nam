"use client";

import { ArrowLeft, CheckCircle2, Cpu, Package, ShieldCheck, ShoppingBag, Sparkles, Truck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { useProductDetail } from "../hooks/useProductDetail";
import { useStoreCart } from "../hooks/useStoreCart";
import { resolveProductImage } from "../productImage";
import { StoreFooter } from "./StoreFooter";
import { StoreHeader } from "./StoreHeader";

const formatVnd = (n: number) => `${n.toLocaleString("vi-VN")} ₫`;

export interface ProductDetailViewProps {
  slug: string;
}

export function ProductDetailView({ slug }: ProductDetailViewProps) {
  const { product, selectedVariant, setSelectedVariantId, loading, error } =
    useProductDetail(slug);
  const { addItem } = useStoreCart();
  const [activeImage, setActiveImage] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const firstB2bTier = selectedVariant?.b2bTiers[0];
  const discountPct =
    selectedVariant?.compareAtPrice && selectedVariant.compareAtPrice > selectedVariant.retailPrice
      ? Math.round(
          ((selectedVariant.compareAtPrice - selectedVariant.retailPrice) / selectedVariant.compareAtPrice) * 100,
        )
      : null;

  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <StoreHeader />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        <Link href="/shop" className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-700 hover:text-mushroom">
          <ArrowLeft className="h-4 w-4" /> Quay lại Cửa hàng
        </Link>

        {loading ? (
          <div className="h-96 animate-pulse rounded-2xl border border-stone-200 bg-white" />
        ) : error || !product ? (
          <Alert message={error ?? "Không tìm thấy sản phẩm"} />
        ) : (
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Cột trái: Ảnh sản phẩm 3D & Chứng nhận lô */}
            <div className="space-y-4 lg:col-span-5">
              <div className="card-3d overflow-hidden rounded-2xl border border-stone-200/80 bg-white p-4">
                <div className="h-80 overflow-hidden rounded-xl bg-cream-deep">
                  <img
                    src={resolveProductImage(product, activeImage)}
                    alt={product.name}
                    className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
                  />
                </div>

                {product.images.length > 1 && (
                  <div className="mt-3 flex gap-2 overflow-x-auto">
                    {product.images.map((img, idx) => (
                      <button
                        key={img}
                        type="button"
                        onClick={() => setActiveImage(idx)}
                        className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border p-0.5 ${
                          activeImage === idx ? "border-mushroom ring-2 ring-mushroom/20" : "border-stone-200"
                        }`}
                      >
                        <img src={img} alt="" className="h-full w-full rounded-md object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Hồ sơ Lô sản xuất */}
              <div className="space-y-2.5 rounded-2xl border border-stone-200/80 bg-mushroom-soft/60 p-4 text-xs text-stone-800">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-serif text-sm font-semibold text-mushroom">
                    <Cpu className="h-4 w-4" /> Hồ sơ Lô sản xuất
                  </span>
                  {product.defaultBatchCode && (
                    <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-mushroom">
                      {product.defaultBatchCode}
                    </span>
                  )}
                </div>
                <ul className="space-y-1.5 text-stone-700">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-mushroom" />
                    <span>Nuôi trồng nhà nấm IoT chuẩn GACP-WHO</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-mushroom" />
                    <span>Sấy lạnh 25°C bảo toàn Cinnabarin &amp; Beta-Glucan</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-mushroom" />
                    <span>Có tem QR chống giả GS1 trên từng hộp</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Cột phải: Thông tin, Giá, Chọn quy cách */}
            <div className="space-y-5 rounded-2xl border border-stone-200/80 bg-white p-6 lg:col-span-7">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                  <span className="rounded-full bg-mushroom-soft px-3 py-0.5 text-mushroom">
                    {product.categoryName}
                  </span>
                  {product.certifications.map((cert) => (
                    <span
                      key={cert}
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-800"
                    >
                      <ShieldCheck className="h-3 w-3" /> {cert}
                    </span>
                  ))}
                  {product.isCombo && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900">
                      Combo Tiết Kiệm
                    </span>
                  )}
                </div>
                <h1 className="font-serif text-2xl font-bold tracking-[-0.02em] text-stone-900 sm:text-3xl">
                  {product.name}
                </h1>
                {product.shortDesc && <p className="text-sm text-stone-600">{product.shortDesc}</p>}
              </div>

              {selectedVariant && (
                <div className="space-y-1.5 rounded-xl bg-cream p-4">
                  <div className="flex flex-wrap items-baseline gap-3 tabular-nums">
                    <span className="text-3xl font-bold text-mushroom">
                      {formatVnd(selectedVariant.retailPrice)}
                    </span>
                    {selectedVariant.compareAtPrice && (
                      <span className="text-base text-stone-400 line-through">
                        {formatVnd(selectedVariant.compareAtPrice)}
                      </span>
                    )}
                    {discountPct !== null && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                        Tiết kiệm {discountPct}%
                      </span>
                    )}
                  </div>
                  {firstB2bTier && (
                    <p className="text-xs font-medium text-amber-800 tabular-nums">
                      Giá sỉ Đại lý / Nhà thuốc từ {firstB2bTier.minQty} {selectedVariant.unit}: chỉ từ{" "}
                      <strong>{formatVnd(firstB2bTier.tier1)}</strong>
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <p className="text-sm font-semibold text-stone-900">Chọn quy cách:</p>
                <div className="flex flex-wrap gap-2">
                  {product.variants.map((v) => {
                    const active = v.id === selectedVariant?.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariantId(v.id)}
                        className={`rounded-xl border px-4 py-2 text-sm font-medium transition-all ${
                          active
                            ? "border-mushroom bg-mushroom text-amber-50 shadow-sm"
                            : "border-stone-200 bg-white text-stone-800 hover:border-mushroom hover:bg-mushroom-soft/50"
                        }`}
                      >
                        {v.packLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {product.isCombo && product.comboItems.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
                  <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-900">
                    <Package className="h-4 w-4" />
                    <span>Bao gồm trong Combo:</span>
                  </div>
                  <ul className="space-y-1.5 text-sm text-amber-950">
                    {product.comboItems.map((ci) => (
                      <li key={ci.id} className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-mushroom" />
                        <span>
                          {ci.componentName} ({ci.packLabel}) × <strong>{ci.quantity}</strong>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-1">
                <Button
                  className="flex-1 bg-mushroom py-3 text-base text-amber-50 hover:bg-mushroom-dark"
                  disabled={!selectedVariant}
                  onClick={() => {
                    if (!selectedVariant) return;
                    addItem(product, selectedVariant, 1);
                    window.dispatchEvent(new Event("mct-open-cart"));
                  }}
                >
                  <ShoppingBag className="h-4 w-4" /> MUA NGAY
                </Button>
                <Button
                  variant="secondary"
                  className="flex-1 border-stone-300 py-3 text-base text-stone-800 hover:bg-cream"
                  disabled={!selectedVariant}
                  onClick={() => {
                    if (!selectedVariant) return;
                    addItem(product, selectedVariant, 1);
                    setNotice(`Đã thêm "${product.name} - ${selectedVariant.packLabel}" vào giỏ hàng!`);
                  }}
                >
                  + Thêm vào giỏ
                </Button>
              </div>

              {notice && <Alert kind="info" message={notice} />}

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-stone-100 pt-4 text-xs text-stone-700">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-mushroom" /> Chính hãng quét QR
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-amber-600" /> Không chất bảo quản, sạch mốc AI
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Truck className="h-4 w-4 text-mushroom" /> Giao nhanh 2–4 ngày
                </span>
              </div>

              {(product.uses || product.usageGuide || product.description) && (
                <div className="space-y-3 border-t border-stone-100 pt-4 text-sm text-stone-700">
                  {product.uses && (
                    <div>
                      <h2 className="font-serif text-base font-semibold text-stone-900">Công dụng nổi bật</h2>
                      <p className="mt-1">{product.uses}</p>
                    </div>
                  )}
                  {product.usageGuide && (
                    <div>
                      <h2 className="font-serif text-base font-semibold text-stone-900">Hướng dẫn sử dụng</h2>
                      <p className="mt-1 whitespace-pre-line">{product.usageGuide}</p>
                    </div>
                  )}
                  {product.description && (
                    <div>
                      <h2 className="font-serif text-base font-semibold text-stone-900">Thông tin thêm</h2>
                      <p className="mt-1 whitespace-pre-line">{product.description}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <StoreFooter />
    </div>
  );
}
