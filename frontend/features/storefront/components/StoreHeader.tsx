"use client";

import { Search, ShoppingBag, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchSuggestions } from "../hooks/useSearchSuggestions";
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
  const [cartTotal, setCartTotal] = useState(0);
  const [keyword, setKeyword] = useState(search);
  const [searchOpen, setSearchOpen] = useState(Boolean(search));
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const readCount = () => {
      try {
        const raw = window.localStorage.getItem("mct_cart_count_v1");
        setCartTotal(raw ? Number(raw) || 0 : 0);
      } catch {
        setCartTotal(0);
      }
    };
    const onUpdated = (e: Event) => {
      const n = (e as CustomEvent<number>).detail;
      if (typeof n === "number") setCartTotal(n);
      else readCount();
    };
    readCount();
    window.addEventListener("mct-cart-updated", onUpdated);
    window.addEventListener("storage", readCount);
    return () => {
      window.removeEventListener("mct-cart-updated", onUpdated);
      window.removeEventListener("storage", readCount);
    };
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
            onClick={() => window.dispatchEvent(new Event("mct-open-cart"))}
            className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-4 py-2 text-sm font-semibold text-mushroom-dark shadow-md transition-colors hover:bg-white"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="tabular-nums">Giỏ hàng ({cartTotal || cartCount})</span>
          </button>
        </div>
      </div>
      </header>
    </>
  );
}
