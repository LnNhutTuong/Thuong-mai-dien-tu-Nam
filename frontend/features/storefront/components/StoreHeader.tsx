"use client";

import { ChevronDown, LogOut, MapPin, Package, Search, ShoppingBag, User, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { notify } from "@/shared/toast";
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
  const [customerName, setCustomerName] = useState("");
  const [keyword, setKeyword] = useState(search);
  const [searchOpen, setSearchOpen] = useState(Boolean(search));
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);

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
    const readCustomer = () => {
      try {
        const tok = window.localStorage.getItem("mct_customer_token_v1");
        const name = window.localStorage.getItem("mct_customer_name_v1") ?? "";
        setCustomerName(tok ? name || "Tài khoản" : "");
      } catch {
        setCustomerName("");
      }
    };
    readCount();
    readCustomer();
    window.addEventListener("mct-cart-updated", onUpdated);
    window.addEventListener("mct-customer-auth-changed", readCustomer);
    window.addEventListener("storage", readCount);
    window.addEventListener("storage", readCustomer);
    return () => {
      window.removeEventListener("mct-cart-updated", onUpdated);
      window.removeEventListener("mct-customer-auth-changed", readCustomer);
      window.removeEventListener("storage", readCount);
      window.removeEventListener("storage", readCustomer);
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
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, []);

  function handleCustomerLogout() {
    try {
      window.localStorage.removeItem("mct_customer_token_v1");
      window.localStorage.removeItem("mct_customer_name_v1");
      // Làm mới giỏ hàng khi đăng xuất để không giữ sản phẩm của tài khoản cũ
      window.localStorage.removeItem("mct_cart_session_v1");
      window.localStorage.removeItem("mct_cart_selected_v1");
      window.localStorage.removeItem("mct_cart_reservation_v1");
      window.localStorage.setItem("mct_cart_count_v1", "0");
      window.dispatchEvent(new CustomEvent("mct-cart-updated", { detail: 0 }));
      window.dispatchEvent(new Event("mct-customer-auth-changed"));
    } catch {
      // ignore storage errors
    }
    setAccountMenuOpen(false);
    setCustomerName("");
    setCartTotal(0);
    notify.success("Đã đăng xuất tài khoản");
    router.push("/shop");
  }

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
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <Link href="/" className="group flex shrink-0 items-center transition-transform duration-200 hover:scale-[1.03]">
          <BrandLogo className="h-[64px] w-auto sm:h-[72px]" darkText={isOverlay} />
        </Link>

        <nav
          className={`hidden items-center gap-4 whitespace-nowrap text-sm font-semibold lg:flex xl:gap-6 ${
            isOverlay ? "text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]" : "text-amber-50/95"
          }`}
        >
          <Link href="/" className="transition-colors hover:text-amber-200">
            Trang chủ
          </Link>
          <Link href="/shop" className="transition-colors hover:text-amber-200">
            Sản phẩm
          </Link>
          <Link href="/shop/track-order" className="transition-colors hover:text-amber-200">
            Tra cứu đơn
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

        <div className="flex shrink-0 items-center gap-2">
          <div ref={wrapperRef} className="relative">
            {searchOpen ? (
              <form
                onSubmit={handleSubmit}
                className="flex items-center gap-1 rounded-full border border-amber-200/60 bg-black/35 py-1 pl-3 pr-1.5 backdrop-blur-md"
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
                  className="h-7 w-32 bg-transparent text-sm text-white placeholder:text-amber-100/75 focus:outline-none sm:w-40 xl:w-48"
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

          {customerName ? (
            <div ref={accountMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((o) => !o)}
                aria-expanded={accountMenuOpen}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  isOverlay
                    ? "border-white/35 bg-black/25 text-white hover:bg-black/40"
                    : "border-amber-200/35 bg-white/10 text-amber-50 hover:bg-white/20"
                }`}
              >
                <User className="h-3.5 w-3.5 shrink-0" />
                <span className="max-w-[115px] truncate xl:max-w-[155px]">{customerName}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                    accountMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-stone-200 bg-white text-stone-800 shadow-xl">
                  <div className="border-b border-stone-100 bg-[#FCF7F2] px-4 py-3">
                    <div className="text-[11px] font-medium text-stone-500">Thành viên</div>
                    <div className="mt-0.5 text-sm font-bold leading-snug text-stone-900 break-words">
                      {customerName}
                    </div>
                  </div>
                  <div className="p-1.5 text-xs font-medium">
                    <Link
                      href="/shop/account"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-stone-700 transition-colors hover:bg-[#FDF3F0] hover:text-[#9E3F35]"
                    >
                      <User className="h-4 w-4 text-stone-400" />
                      <span>Thông tin tài khoản &amp; Điểm</span>
                    </Link>
                    <Link
                      href="/shop/account?tab=orders"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-stone-700 transition-colors hover:bg-[#FDF3F0] hover:text-[#9E3F35]"
                    >
                      <Package className="h-4 w-4 text-stone-400" />
                      <span>Đơn hàng của tôi</span>
                    </Link>
                    <Link
                      href="/shop/account?tab=addresses"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-stone-700 transition-colors hover:bg-[#FDF3F0] hover:text-[#9E3F35]"
                    >
                      <MapPin className="h-4 w-4 text-stone-400" />
                      <span>Sổ địa chỉ</span>
                    </Link>
                  </div>
                  <div className="border-t border-stone-100 p-1.5">
                    <button
                      type="button"
                      onClick={handleCustomerLogout}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-stone-600 transition-colors hover:bg-rose-50 hover:text-[#9E3F35]"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link
              href="/shop/login"
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
                isOverlay
                  ? "border-white/35 bg-black/25 text-white hover:bg-black/40"
                  : "border-amber-200/35 bg-white/10 text-amber-50 hover:bg-white/20"
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span>Đăng nhập</span>
            </Link>
          )}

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
