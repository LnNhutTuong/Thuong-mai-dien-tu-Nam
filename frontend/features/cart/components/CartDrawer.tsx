"use client";

import { Clock, Minus, Plus, ShieldCheck, ShoppingBag, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useCart } from "../hooks/useCart";

interface CartAddEventDetail {
  variantId: number;
  quantity?: number;
  openDrawer?: boolean;
  buyNow?: boolean;
}

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function CartQtyInput({
  quantity,
  onCommit,
}: {
  quantity: number;
  onCommit: (nextQty: number) => void;
}) {
  const [draft, setDraft] = useState(String(quantity));

  useEffect(() => {
    setDraft(String(quantity));
  }, [quantity]);

  function commit() {
    const parsed = Number.parseInt(draft.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setDraft(String(quantity));
      return;
    }
    const clamped = Math.min(999, parsed);
    setDraft(String(clamped));
    if (clamped !== quantity) {
      onCommit(clamped);
    }
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label="Nhập số lượng"
      value={draft}
      onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.currentTarget.blur();
        }
      }}
      className="h-6 w-11 rounded-md border border-stone-200 bg-white text-center text-xs font-semibold tabular-nums text-stone-900 focus:border-mushroom focus:outline-none"
    />
  );
}

export function CartDrawer() {
  const {
    items,
    totalItems,
    selectedIds,
    selectedLineCount,
    selectedItemsCount,
    selectedSubtotal,
    allSelected,
    loading,
    reserving,
    error,
    reservation,
    remainingSeconds,
    reload,
    toggleSelect,
    toggleSelectAll,
    addItem,
    updateQty,
    removeItem,
    clearCart,
    reserve,
  } = useCart();

  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onOpen = () => {
      setOpen(true);
      void reload();
    };
    const onReload = () => {
      void reload();
    };
    const onAdd = (e: Event) => {
      const detail = (e as CustomEvent<CartAddEventDetail>).detail;
      if (!detail?.variantId) return;
      void addItem(detail.variantId, detail.quantity ?? 1, {
        selectOnly: Boolean(detail.buyNow),
        silentToast: Boolean(detail.buyNow),
      }).then((addedItemId) => {
        if (addedItemId === null) return;
        if (detail.buyNow) {
          setOpen(false);
          router.push(`/shop/checkout?item=${addedItemId}`);
        } else if (detail.openDrawer) {
          setOpen(true);
        }
      });
    };

    window.addEventListener("mct-open-cart", onOpen);
    window.addEventListener("mct-cart-reload", onReload);
    window.addEventListener("mct-cart-add", onAdd);
    return () => {
      window.removeEventListener("mct-open-cart", onOpen);
      window.removeEventListener("mct-cart-reload", onReload);
      window.removeEventListener("mct-cart-add", onAdd);
    };
  }, [addItem, reload, router]);

  async function handleCheckoutClick() {
    try {
      window.localStorage.setItem("mct_cart_selected_v1", JSON.stringify(selectedIds));
    } catch {
      // Bỏ qua
    }
    const res = await reserve();
    if (res) {
      setOpen(false);
      window.dispatchEvent(new Event("mct-checkout-reload"));
      router.push("/shop/checkout");
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm"
      onClick={() => setOpen(false)}
    >
      <aside
        aria-label="Giỏ hàng Mộc Chi Thảo"
        className="flex h-full w-full max-w-md flex-col bg-cream text-stone-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-200 bg-white px-5 py-4">
          <div className="flex items-center gap-2 text-lg font-bold uppercase text-stone-900">
            <ShoppingBag className="h-5 w-5 text-mushroom" />
            <span>Giỏ hàng ({totalItems})</span>
          </div>
          <button
            type="button"
            aria-label="Đóng giỏ hàng"
            onClick={() => setOpen(false)}
            className="rounded-full p-1.5 text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Đồng hồ đếm ngược giữ chỗ tồn kho 15 phút */}
        {reservation && remainingSeconds > 0 && (
          <div className="border-b border-emerald-200 bg-emerald-50 px-5 py-3 text-xs text-emerald-950">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-bold">
                <Clock className="h-4 w-4 text-emerald-700" />
                Đang giữ hàng cho bạn trong
              </span>
              <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-white">
                {formatCountdown(remainingSeconds)}
              </span>
            </div>
            {reservation.lotCodes.length > 0 && (
              <div className="mt-1 flex items-center gap-1 text-[11px] text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>Mã lô giữ cho bạn: {reservation.lotCodes.join(", ")}</span>
              </div>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5">
          {loading && items.length === 0 ? (
            <div className="space-y-3">
              {[1, 2].map((n) => (
                <div key={n} className="h-20 animate-pulse rounded-xl bg-white" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center space-y-3 text-center">
              <ShoppingBag className="h-10 w-10 text-stone-300" />
              <p className="text-sm text-stone-600">Giỏ hàng của bạn đang trống.</p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full bg-mushroom px-5 py-2 text-xs font-bold uppercase text-amber-50 hover:bg-mushroom-dark"
              >
                Tiếp tục chọn sản phẩm
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Thanh Chọn tất cả */}
              <div className="flex items-center justify-between rounded-xl border border-stone-200/80 bg-white px-3.5 py-2.5 text-xs">
                <label className="flex cursor-pointer items-center gap-2.5 font-semibold text-stone-800 select-none">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    className="h-4 w-4 cursor-pointer rounded border-stone-300 accent-[#9E3F35]"
                  />
                  <span>
                    Chọn tất cả ({selectedLineCount}/{items.length} sản phẩm)
                  </span>
                </label>
                <span className="text-[11px] font-medium text-stone-500">
                  Đã chọn {selectedItemsCount} món
                </span>
              </div>

              <ul className="space-y-3">
                {items.map((item) => {
                  const checked = selectedIds.includes(item.id);
                  return (
                    <li
                      key={item.id}
                      className={`flex items-start gap-2.5 rounded-xl border bg-white p-3 transition-colors ${
                        checked
                          ? "border-[#9E3F35]/40 shadow-2xs"
                          : "border-stone-200/80 opacity-75"
                      }`}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Chọn ${item.name}`}
                        checked={checked}
                        onChange={() => toggleSelect(item.id)}
                        className="mt-5 h-4 w-4 shrink-0 cursor-pointer rounded border-stone-300 accent-[#9E3F35]"
                      />
                      <img
                        src={item.image}
                        alt={item.name}
                        className="h-16 w-16 shrink-0 rounded-lg bg-cream-deep object-cover"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <Link
                          href={`/shop/products/${item.slug}`}
                          onClick={() => setOpen(false)}
                          className="line-clamp-1 text-sm font-bold text-stone-900 hover:text-mushroom"
                        >
                          {item.name}
                        </Link>
                        <div className="text-xs text-stone-600">{item.packLabel}</div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-sm font-bold tabular-nums text-mushroom">
                            {item.lineTotal.toLocaleString("vi-VN")} ₫
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label="Giảm số lượng"
                              onClick={() => void updateQty(item.id, item.quantity - 1)}
                              className="flex h-6 w-6 items-center justify-center rounded-md border border-stone-200 text-stone-700 hover:bg-stone-100"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <CartQtyInput
                              quantity={item.quantity}
                              onCommit={(nextQty) => void updateQty(item.id, nextQty)}
                            />
                            <button
                              type="button"
                              aria-label="Tăng số lượng"
                              onClick={() => void updateQty(item.id, item.quantity + 1)}
                              className="flex h-6 w-6 items-center justify-center rounded-md border border-stone-200 text-stone-700 hover:bg-stone-100"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              aria-label="Xóa sản phẩm"
                              onClick={() => void removeItem(item.id)}
                              className="ml-1 rounded-md p-1 text-stone-500 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="space-y-3 border-t border-stone-200 bg-white p-5">
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                {error}
              </div>
            )}
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-stone-600">
                Tạm tính ({selectedItemsCount} món đã chọn)
              </span>
              <span className="text-lg font-bold tabular-nums text-mushroom">
                {selectedSubtotal.toLocaleString("vi-VN")} ₫
              </span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void clearCart()}
                className="rounded-full border border-stone-300 px-4 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                Xóa giỏ
              </button>
              <button
                type="button"
                disabled={reserving || selectedLineCount === 0}
                onClick={() => void handleCheckoutClick()}
                className="flex-1 rounded-full bg-mushroom px-5 py-2.5 text-xs font-bold uppercase text-amber-50 transition-colors hover:bg-mushroom-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                {reserving
                  ? "Đang chuẩn bị đơn..."
                  : `Tiến hành đặt hàng (${selectedItemsCount})`}
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
