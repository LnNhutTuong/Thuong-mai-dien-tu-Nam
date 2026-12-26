import { apiRequest } from "@/shared/http";
import type { CartDto, CartItem, CartReservation, CartReserveDto, CartState } from "./types";

const IMAGE_BY_SLUG_HINT: ReadonlyArray<[string, string]> = [
  ["vien-nang", "/images/prod-vien-nang.jpg"],
  ["cao-chiet", "/images/prod-cao-vien.jpg"],
  ["combo", "/images/prod-combo.jpg"],
  ["phoi", "/images/prod-phoi.jpg"],
  ["tra-", "/images/prod-tra.jpg"],
];

function resolveCartImage(slug: string, image: string | null): string {
  if (image) return image;
  for (const [hint, path] of IMAGE_BY_SLUG_HINT) {
    if (slug.includes(hint)) return path;
  }
  return "/images/prod-say-lanh.jpg";
}

function toCartState(d: CartDto): CartState {
  const items: CartItem[] = (d.items ?? []).map((it) => ({
    id: it.id,
    variantId: it.variant_id,
    productId: it.product_id,
    ecomProductId: it.ecom_product_id,
    slug: it.slug,
    name: it.name,
    packLabel: it.pack_label,
    sku: it.sku,
    image: resolveCartImage(it.slug, it.image),
    isCombo: it.is_combo,
    unitPrice: Number(it.unit_price),
    quantity: it.quantity,
    lineTotal: Number(it.line_total),
  }));
  return {
    sessionId: d.session_id,
    customerId: d.customer_id,
    totalItems: d.total_items,
    subtotal: Number(d.subtotal),
    items,
  };
}

function sessionHeaders(sessionId: string): Record<string, string> {
  return sessionId ? { "X-Cart-Session": sessionId } : {};
}

export async function getCart(sessionId: string): Promise<CartState> {
  const d = await apiRequest<CartDto>("GET", "/ecom/cart", undefined, sessionHeaders(sessionId));
  return toCartState(d);
}

export async function addCartItem(
  sessionId: string,
  variantId: number,
  quantity = 1,
): Promise<CartState> {
  const d = await apiRequest<CartDto>(
    "POST",
    "/ecom/cart/items",
    { variant_id: variantId, quantity },
    sessionHeaders(sessionId),
  );
  return toCartState(d);
}

export async function updateCartItem(
  sessionId: string,
  itemId: number,
  quantity: number,
): Promise<CartState> {
  const d = await apiRequest<CartDto>(
    "PATCH",
    `/ecom/cart/items/${itemId}`,
    { quantity },
    sessionHeaders(sessionId),
  );
  return toCartState(d);
}

export async function deleteCartItem(sessionId: string, itemId: number): Promise<CartState> {
  const d = await apiRequest<CartDto>(
    "DELETE",
    `/ecom/cart/items/${itemId}`,
    undefined,
    sessionHeaders(sessionId),
  );
  return toCartState(d);
}

export async function clearCart(sessionId: string): Promise<CartState> {
  const d = await apiRequest<CartDto>("DELETE", "/ecom/cart", undefined, sessionHeaders(sessionId));
  return toCartState(d);
}

export async function mergeGuestCart(sessionId: string): Promise<CartState> {
  const d = await apiRequest<CartDto>("POST", "/ecom/cart/merge", { session_id: sessionId });
  return toCartState(d);
}

export async function reserveCart(
  sessionId: string,
  itemIds?: number[],
): Promise<CartReservation> {
  const payload = itemIds ? { item_ids: itemIds } : undefined;
  const d = await apiRequest<CartReserveDto>(
    "POST",
    "/ecom/cart/reserve",
    payload,
    sessionHeaders(sessionId),
  );
  return {
    reservationToken: d.reservation_token,
    expiresAt: d.expires_at,
    ttlSeconds: d.ttl_seconds,
    lotCodes: Array.from(new Set((d.allocations ?? []).map((a) => a.lot_code))),
  };
}
