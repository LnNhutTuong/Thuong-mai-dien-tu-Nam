"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import * as service from "../service";
import type { CartItem, CartReservation, CartState } from "../types";

const SESSION_KEY = "mct_cart_session_v1";
const SELECTED_KEY = "mct_cart_selected_v1";
const COUNT_KEY = "mct_cart_count_v1";
const RESERVE_KEY = "mct_cart_reservation_v1";
const CART_UPDATED_EVENT = "mct-cart-updated";

function ensureSessionId(): string {
  if (typeof window === "undefined") return "";
  try {
    let sid = window.localStorage.getItem(SESSION_KEY) ?? "";
    if (!sid) {
      sid =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID().replace(/-/g, "")
          : `guest_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(SESSION_KEY, sid);
    }
    return sid;
  } catch {
    return "";
  }
}

function broadcastCount(totalItems: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(COUNT_KEY, String(totalItems));
    window.dispatchEvent(new CustomEvent<number>(CART_UPDATED_EVENT, { detail: totalItems }));
  } catch {
    // Bỏ qua nếu trình duyệt chặn storage
  }
}

function readReservation(): CartReservation | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(RESERVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CartReservation;
    if (new Date(parsed.expiresAt).getTime() <= Date.now()) {
      window.localStorage.removeItem(RESERVE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveReservation(res: CartReservation | null) {
  if (typeof window === "undefined") return;
  try {
    if (res) {
      window.localStorage.setItem(RESERVE_KEY, JSON.stringify(res));
    } else {
      window.localStorage.removeItem(RESERVE_KEY);
    }
  } catch {
    // Bỏ qua
  }
}

export interface UseCartResult {
  items: CartItem[];
  totalItems: number;
  subtotal: number;
  selectedIds: number[];
  selectedLineCount: number;
  selectedItemsCount: number;
  selectedSubtotal: number;
  allSelected: boolean;
  loading: boolean;
  reserving: boolean;
  error: string | null;
  reservation: CartReservation | null;
  remainingSeconds: number;
  reload: () => Promise<void>;
  toggleSelect: (itemId: number) => void;
  toggleSelectAll: () => void;
  addItem: (
    variantId: number,
    quantity?: number,
    options?: { selectOnly?: boolean; silentToast?: boolean },
  ) => Promise<boolean>;
  updateQty: (itemId: number, quantity: number) => Promise<void>;
  removeItem: (itemId: number) => Promise<void>;
  clearCart: () => Promise<void>;
  mergeGuest: () => Promise<void>;
  reserve: () => Promise<CartReservation | null>;
}

const EMPTY_CART: CartState = {
  sessionId: null,
  customerId: null,
  totalItems: 0,
  subtotal: 0,
  items: [],
};

export function useCart(): UseCartResult {
  const [cart, setCart] = useState<CartState>(EMPTY_CART);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const knownIdsRef = useRef<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [reserving, setReserving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reservation, setReservation] = useState<CartReservation | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  const applyCart = useCallback((next: CartState) => {
    if (next.sessionId && typeof window !== "undefined") {
      try {
        window.localStorage.setItem(SESSION_KEY, next.sessionId);
      } catch {
        // Bỏ qua
      }
    }
    setCart(next);
    const nextIds = next.items.map((it) => it.id);
    const nextIdSet = new Set(nextIds);
    const prevKnown = knownIdsRef.current;
    setSelectedIds((prevSelected) => {
      const kept = prevSelected.filter((id) => nextIdSet.has(id));
      const newlyAdded = nextIds.filter((id) => !prevKnown.has(id));
      const merged = Array.from(new Set([...kept, ...newlyAdded]));
      try {
        window.localStorage.setItem(SELECTED_KEY, JSON.stringify(merged));
      } catch {
        // Bỏ qua
      }
      return merged;
    });
    knownIdsRef.current = nextIdSet;
    broadcastCount(next.totalItems);
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sid = ensureSessionId();
      const data = await service.getCart(sid);
      applyCart(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [applyCart]);

  useEffect(() => {
    setReservation(readReservation());
    void reload();
  }, [reload]);

  // Đồng hồ đếm ngược giữ chỗ tồn kho 15 phút
  useEffect(() => {
    if (!reservation) {
      setRemainingSeconds(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(reservation.expiresAt).getTime() - Date.now()) / 1000),
      );
      setRemainingSeconds(diff);
      if (diff === 0) {
        saveReservation(null);
        setReservation(null);
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [reservation]);

  const invalidateReservation = useCallback(() => {
    saveReservation(null);
    setReservation(null);
    setRemainingSeconds(0);
  }, []);

  const addItem = useCallback(
    async (
      variantId: number,
      quantity = 1,
      options?: { selectOnly?: boolean; silentToast?: boolean },
    ): Promise<boolean> => {
      setError(null);
      invalidateReservation();
      try {
        const sid = ensureSessionId();
        const next = await service.addCartItem(sid, variantId, quantity);
        applyCart(next);
        if (options?.selectOnly) {
          const added = next.items.find((it) => it.variantId === variantId);
          if (added) {
            setSelectedIds([added.id]);
            try {
              window.localStorage.setItem(SELECTED_KEY, JSON.stringify([added.id]));
            } catch {
              // Bỏ qua
            }
          }
        }
        if (!options?.silentToast) {
          notify.success("Đã thêm vào giỏ hàng");
        }
        return true;
      } catch (err) {
        const msg = errorMessage(err);
        setError(msg);
        notify.error("Không thể thêm vào giỏ hàng", msg);
        return false;
      }
    },
    [applyCart, invalidateReservation],
  );

  const updateQty = useCallback(
    async (itemId: number, quantity: number) => {
      setError(null);
      invalidateReservation();
      try {
        const sid = ensureSessionId();
        const next = await service.updateCartItem(sid, itemId, Math.max(0, quantity));
        applyCart(next);
      } catch (err) {
        const msg = errorMessage(err);
        setError(msg);
        notify.error("Không cập nhật được số lượng", msg);
      }
    },
    [applyCart, invalidateReservation],
  );

  const removeItem = useCallback(
    async (itemId: number) => {
      setError(null);
      invalidateReservation();
      try {
        const sid = ensureSessionId();
        const next = await service.deleteCartItem(sid, itemId);
        applyCart(next);
        notify.success("Đã xóa sản phẩm khỏi giỏ");
      } catch (err) {
        const msg = errorMessage(err);
        setError(msg);
        notify.error("Không xóa được sản phẩm", msg);
      }
    },
    [applyCart, invalidateReservation],
  );

  const clearCart = useCallback(async () => {
    setError(null);
    invalidateReservation();
    try {
      const sid = ensureSessionId();
      const next = await service.clearCart(sid);
      applyCart(next);
      notify.success("Đã làm trống giỏ hàng");
    } catch (err) {
      const msg = errorMessage(err);
      setError(msg);
      notify.error("Không xóa được giỏ hàng", msg);
    }
  }, [applyCart, invalidateReservation]);

  const mergeGuest = useCallback(async () => {
    const sid = ensureSessionId();
    if (!sid) return;
    try {
      const next = await service.mergeGuestCart(sid);
      applyCart(next);
      notify.success("Đã gộp giỏ hàng vào tài khoản");
    } catch (err) {
      notify.error("Không thể gộp giỏ hàng", errorMessage(err));
    }
  }, [applyCart]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedItems = useMemo(
    () => cart.items.filter((it) => selectedSet.has(it.id)),
    [cart.items, selectedSet],
  );
  const selectedLineCount = selectedItems.length;
  const selectedItemsCount = useMemo(
    () => selectedItems.reduce((sum, it) => sum + it.quantity, 0),
    [selectedItems],
  );
  const selectedSubtotal = useMemo(
    () => selectedItems.reduce((sum, it) => sum + it.lineTotal, 0),
    [selectedItems],
  );
  const allSelected = cart.items.length > 0 && selectedLineCount === cart.items.length;

  const toggleSelect = useCallback(
    (itemId: number) => {
      invalidateReservation();
      setError(null);
      setSelectedIds((prev) => {
        const next = prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId];
        try {
          window.localStorage.setItem(SELECTED_KEY, JSON.stringify(next));
        } catch {
          // Bỏ qua
        }
        return next;
      });
    },
    [invalidateReservation],
  );

  const toggleSelectAll = useCallback(() => {
    invalidateReservation();
    setError(null);
    setSelectedIds((prev) => {
      const next = prev.length === cart.items.length ? [] : cart.items.map((it) => it.id);
      try {
        window.localStorage.setItem(SELECTED_KEY, JSON.stringify(next));
      } catch {
        // Bỏ qua
      }
      return next;
    });
  }, [cart.items, invalidateReservation]);

  const reserve = useCallback(async (): Promise<CartReservation | null> => {
    if (selectedIds.length === 0) {
      const msg = "Vui lòng tích chọn ít nhất 1 sản phẩm để giữ hàng & đặt mua";
      setError(msg);
      notify.error("Chưa chọn sản phẩm", msg);
      return null;
    }
    setReserving(true);
    setError(null);
    try {
      const sid = ensureSessionId();
      const res = await service.reserveCart(sid, selectedIds);
      saveReservation(res);
      setReservation(res);
      notify.success("Đã giữ tồn kho trong 15 phút", "Vui lòng hoàn tất đặt hàng trước khi hết giờ");
      return res;
    } catch (err) {
      const msg = errorMessage(err);
      setError(msg);
      notify.error("Chưa thể giữ chỗ tồn kho", msg);
      return null;
    } finally {
      setReserving(false);
    }
  }, [selectedIds]);

  return {
    items: cart.items,
    totalItems: cart.totalItems,
    subtotal: cart.subtotal,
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
    mergeGuest,
    reserve,
  };
}
