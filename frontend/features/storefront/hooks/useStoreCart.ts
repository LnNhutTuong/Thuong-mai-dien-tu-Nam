"use client";

import { useCallback, useEffect, useState } from "react";
import { resolveProductImage } from "../productImage";
import type { StoreCartItem, StoreProduct, StoreVariant } from "../types";

const CART_STORAGE_KEY = "mct_store_cart_v1";
const CART_EVENT = "mct-cart-updated";

function readCart(): StoreCartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoreCartItem[]) : [];
  } catch {
    return [];
  }
}

function writeCart(items: StoreCartItem[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(CART_EVENT));
  } catch {
    // Bỏ qua nếu trình duyệt chặn storage
  }
}

export function useStoreCart() {
  const [items, setItems] = useState<StoreCartItem[]>([]);

  useEffect(() => {
    setItems(readCart());
    const sync = () => setItems(readCart());
    window.addEventListener(CART_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CART_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const addItem = useCallback((product: StoreProduct, variant: StoreVariant, qty = 1) => {
    const current = readCart();
    const existingIdx = current.findIndex((i) => i.variantId === variant.id);
    const next = [...current];
    if (existingIdx >= 0) {
      next[existingIdx] = {
        ...next[existingIdx],
        quantity: next[existingIdx].quantity + qty,
      };
    } else {
      next.push({
        productId: product.id,
        slug: product.slug,
        name: product.name,
        image: resolveProductImage(product),
        variantId: variant.id,
        packLabel: variant.packLabel,
        sku: variant.sku,
        unitPrice: variant.retailPrice,
        quantity: qty,
      });
    }
    writeCart(next);
    setItems(next);
  }, []);

  const updateQty = useCallback((variantId: number, qty: number) => {
    const current = readCart();
    const next =
      qty <= 0
        ? current.filter((i) => i.variantId !== variantId)
        : current.map((i) => (i.variantId === variantId ? { ...i, quantity: qty } : i));
    writeCart(next);
    setItems(next);
  }, []);

  const removeItem = useCallback((variantId: number) => {
    const next = readCart().filter((i) => i.variantId !== variantId);
    writeCart(next);
    setItems(next);
  }, []);

  const clearCart = useCallback(() => {
    writeCart([]);
    setItems([]);
  }, []);

  const totalCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

  return {
    items,
    totalCount,
    subtotal,
    addItem,
    updateQty,
    removeItem,
    clearCart,
  };
}
