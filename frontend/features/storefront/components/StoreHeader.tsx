"use client";

import { Minus, Plus, Search, ShoppingBag, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchSuggestions } from "../hooks/useSearchSuggestions";
import { useStoreCart } from "../hooks/useStoreCart";
import { resolveProductImage } from "../productImage";
import { BrandLogo } from "./BrandLogo";

export interface StoreHeaderProps {
  search?: string;
  onSearchSubmit?: (query: string) => void;
  cartCount?: number;
  transparentOverHero?: boolean;
}

export function StoreHeader({
  search = "",
  onSearchSubmit,
  cartCount = 0,
  transparentOverHero = false,
}: StoreHeaderProps) {
  const router = useRouter();
  const { items: cartItems, totalCount: cartTotal, subtotal, updateQty, removeItem, clearCart } = useStoreCart();
  const [keyword, setKeyword] = useState(search);
  const [searchOpen, setSearchOpen] = useState(Boolean(search));
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const openCart = () => setCartOpen(true);
    window.addEventListener("mct-open-cart", openCart);
    return () => window.removeEventListener("mct-open-cart", openCart);
  }, []);

  const { suggestions, loading: suggestionsLoading } = useSearchSuggestions(
    keyword,
    searchOpen && dropdownOpen,
  );

  useEffect(() => {
    setKeyword(search);
    if (search) setSearchOpen(true);
  }, [search]);

  useEffect(() => {
    if (!transparentOverHero) return;
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [transparentOverHero]);

  useEffect(() => {
    if (searchOpen) inputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, []);

  function navigateSearch(q: string) {
    const trimmed = q.trim();
    setDropdownOpen(false);
    if (trimmed) {
      router.push(`/shop/search?q=${encodeURIComponent(trimmed)}`);
      return;
    }
    if (onSearchSubmit) {
      onSearchSubmit("");
    } else {
      router.push("/shop");
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    navigateSearch(keyword);
  }

  function handleClear() {
    if (keyword) {
      setKeyword("");
      setDropdownOpen(false);
      inputRef.current?.focus();
      return;
    }
    setSearchOpen(false);
    setDropdownOpen(false);
  }

  const isOverlay = transparentOverHero && !scrolled;

  return (
    <>
      <header
      className={`z-40 w-full transition-all duration-300 ${
        transparentOverHero ? "fixed left-0 right-0 top-0" : "sticky top-0"
      } ${
        isOverlay
          ? "bg-transparent text-white"
          : "bg-[#5C1812]/95 text-amber-50 shadow-[0_8px_24px_-8px_rgba(42,10,7,0.55)] backdrop-blur-md"
      }`}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-2 sm:px-6">
        <Link href="/" className="group flex items-center transition-transform duration-200 hover:scale-[1.03]">
          <BrandLogo className="h-[70px] w-auto sm:h-[76px]" darkText={isOverlay} />
        </Link>

        <nav
          className={`hidden items-center gap-7 text-sm font-semibold md:flex ${
            isOverlay ? "text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]" : "text-amber-50/95"
          }`}
        >
          <Link href="/" className="transition-colors hover:text-amber-200">
            Trang chủ
          </Link>
          <Link href="/shop" className="transition-colors hover:text-amber-200">
            Sản phẩm
          </Link>
          <Link
            href="/shop?category=PHOI-GIONG#catalog-section"
            className="transition-colors hover:text-amber-200"
          >
            Hợp tác B2B/HTX
          </Link>
          <a
            href="https://iot.megatechaiag.com/"
            target="_blank"
            rel="noreferrer"
            className="transition-colors hover:text-amber-200"
          >
            Tra cứu SCADA
          </a>
        </nav>

        <div className="flex items-center gap-2.5">
          <div ref={wrapperRef} className="relative">
            {searchOpen ? (
              <form
                onSubmit={handleSubmit}
                className="flex items-center gap-1 rounded-full border border-amber-200/60 bg-black/35 py-1 pl-3.5 pr-1.5 backdrop-blur-md"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={keyword}
                  onFocus={() => setDropdownOpen(true)}
                  onChange={(e) => {
                    setKeyword(e.target.value);
                    setDropdownOpen(true);
                  }}
                  placeholder="Tìm nấm, trà, combo..."
                  className="h-7 w-40 bg-transparent text-sm text-white placeholder:text-amber-100/75 focus:outline-none sm:w-52"
                />
                <button
                  type="button"
                  aria-label={keyword ? "Xóa từ khóa" : "Đóng tìm kiếm"}
                  onClick={handleClear}
                  className="rounded-full p-1 text-amber-200/80 transition-colors hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                <button
                  type="submit"
                  aria-label="Tìm kiếm"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-300 text-mushroom-dark transition-colors hover:bg-amber-200"
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                aria-label="Mở tìm kiếm"
                onClick={() => {
                  setSearchOpen(true);
                  setDropdownOpen(true);
                }}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/40 bg-black/25 text-white backdrop-blur-sm transition-colors hover:bg-black/40"
              >
                <Search className="h-4 w-4" />
              </button>
            )}

            {searchOpen && dropdownOpen && keyword.trim().length > 0 && (
              <div className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-stone-200 bg-white text-stone-900 shadow-2xl sm:w-96">
                {suggestionsLoading ? (
                  <div className="px-4 py-3 text-xs text-stone-500">Đang tìm sản phẩm...</div>
                ) : suggestions.length === 0 ? (
                  <div className="px-4 py-3 text-xs text-stone-500">
                    Không có gợi ý nhanh cho “{keyword.trim()}”. Bấm kính lúp để xem kết quả.
                  </div>
                ) : (
                  <ul className="divide-y divide-stone-100">
                    {suggestions.map((p) => {
                      const minPrice = p.variants.length
                        ? Math.min(...p.variants.map((v) => v.retailPrice))
                        : null;
                      return (
                        <li key={p.id}>
                          <Link
                            href={`/shop/products/${p.slug}`}
                            onClick={() => setDropdownOpen(false)}
                            className="flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-cream"
                          >
                            <img
                              src={resolveProductImage(p)}
                              alt={p.name}
                              className="h-11 w-11 shrink-0 rounded-lg object-cover bg-cream-deep"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-semibold text-stone-900">{p.name}</div>
                              <div className="truncate text-[11px] text-stone-500">{p.categoryName}</div>
                            </div>
                            {minPrice !== null && (
                              <div className="shrink-0 text-xs font-bold tabular-nums text-mushroom">
                                {minPrice.toLocaleString("vi-VN")} ₫
                              </div>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <button
                  type="button"
                  onClick={() => navigateSearch(keyword)}
                  className="flex w-full items-center justify-center gap-1.5 border-t border-stone-100 bg-cream/80 px-4 py-2.5 text-xs font-semibold text-mushroom transition-colors hover:bg-cream-deep"
                >
                  <Search className="h-3.5 w-3.5" />
                  Xem tất cả kết quả cho “{keyword.trim()}”
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-4 py-2 text-sm font-semibold text-mushroom-dark shadow-md transition-colors hover:bg-white"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="tabular-nums">Giỏ hàng ({cartTotal || cartCount})</span>
          </button>
        </div>
      </div>
      </header>

      {/* Ngăn kéo Giỏ hàng (đặt ngoài header để không bị kẹt chiều cao bởi backdrop-blur) */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm"
          onClick={() => setCartOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col bg-cream text-stone-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-200 bg-white px-5 py-4">
              <div className="flex items-center gap-2 font-serif text-lg font-bold text-stone-900">
                <ShoppingBag className="h-5 w-5 text-mushroom" />
                <span>Giỏ hàng ({cartTotal})</span>
              </div>
              <button
                type="button"
                aria-label="Đóng giỏ hàng"
                onClick={() => setCartOpen(false)}
                className="rounded-full p-1.5 text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {cartItems.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center space-y-3 text-center">
                  <ShoppingBag className="h-10 w-10 text-stone-300" />
                  <p className="text-sm text-stone-600">Giỏ hàng của bạn đang trống.</p>
                  <button
                    type="button"
                    onClick={() => setCartOpen(false)}
                    className="rounded-full bg-mushroom px-5 py-2 text-xs font-semibold text-amber-50 hover:bg-mushroom-dark"
                  >
                    Tiếp tục chọn sản phẩm
                  </button>
                </div>
              ) : (
                <ul className="space-y-3">
                  {cartItems.map((item) => (
                    <li
                      key={item.variantId}
                      className="flex gap-3 rounded-xl border border-stone-200/80 bg-white p-3"
                    >
                      <img
                        src={item.image}
                        alt={item.name}
                        className="h-16 w-16 shrink-0 rounded-lg object-cover bg-cream-deep"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <Link
                          href={`/shop/products/${item.slug}`}
                          onClick={() => setCartOpen(false)}
                          className="line-clamp-1 font-serif text-sm font-semibold text-stone-900 hover:text-mushroom"
                        >
                          {item.name}
                        </Link>
                        <div className="text-xs text-stone-500">{item.packLabel}</div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-sm font-bold tabular-nums text-mushroom">
                            {(item.unitPrice * item.quantity).toLocaleString("vi-VN")} ₫
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label="Giảm số lượng"
                              onClick={() => updateQty(item.variantId, item.quantity - 1)}
                              className="flex h-6 w-6 items-center justify-center rounded-md border border-stone-200 text-stone-700 hover:bg-stone-100"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-6 text-center text-xs font-semibold tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label="Tăng số lượng"
                              onClick={() => updateQty(item.variantId, item.quantity + 1)}
                              className="flex h-6 w-6 items-center justify-center rounded-md border border-stone-200 text-stone-700 hover:bg-stone-100"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              aria-label="Xóa sản phẩm"
                              onClick={() => removeItem(item.variantId)}
                              className="ml-1 rounded-md p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {cartItems.length > 0 && (
              <div className="space-y-3 border-t border-stone-200 bg-white p-5">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-stone-600">Tạm tính</span>
                  <span className="text-lg font-bold tabular-nums text-mushroom">
                    {subtotal.toLocaleString("vi-VN")} ₫
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={clearCart}
                    className="rounded-full border border-stone-300 px-4 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                  >
                    Xóa giỏ
                  </button>
                  <button
                    type="button"
                    onClick={() => setCartOpen(false)}
                    className="flex-1 rounded-full bg-mushroom px-5 py-2.5 text-xs font-semibold text-amber-50 hover:bg-mushroom-dark"
                  >
                    Tiếp tục mua sắm
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
