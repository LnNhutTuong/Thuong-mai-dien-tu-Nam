import { apiRequest } from "@/shared/http";
import type {
  CartReserveResponseDto,
  CheckoutCartDto,
  CheckoutCartItem,
  CheckoutOrder,
  CheckoutOrderDto,
  OrderChannel,
  PaymentMethod,
  PaymentStatusDto,
  PaymentStatusResult,
  ShippingCalculateDto,
  ShippingQuote,
} from "./types";

const IMAGE_BY_SLUG_HINT: ReadonlyArray<[string, string]> = [
  ["vien-nang", "/images/prod-vien-nang.jpg"],
  ["cao-chiet", "/images/prod-cao-vien.jpg"],
  ["combo", "/images/prod-combo.jpg"],
  ["phoi", "/images/prod-phoi.jpg"],
  ["tra-", "/images/prod-tra.jpg"],
];

function resolveItemImage(slug: string, image: string | null): string {
  if (image) return image;
  for (const [hint, path] of IMAGE_BY_SLUG_HINT) {
    if (slug.includes(hint)) return path;
  }
  return "/images/prod-say-lanh.jpg";
}

function sessionHeaders(sessionId: string): Record<string, string> {
  const hdrs: Record<string, string> = {};
  if (sessionId) hdrs["X-Cart-Session"] = sessionId;
  if (typeof window !== "undefined") {
    try {
      const custToken = window.localStorage.getItem("mct_customer_token_v1");
      if (custToken) hdrs.Authorization = `Bearer ${custToken}`;
    } catch {
      // Bỏ qua
    }
  }
  return hdrs;
}

export async function fetchCustomerAutofill(): Promise<{
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  province?: string;
  ward?: string;
  streetAddress?: string;
} | null> {
  if (typeof window === "undefined") return null;
  let token = "";
  try {
    token = window.localStorage.getItem("mct_customer_token_v1") ?? "";
  } catch {
    return null;
  }
  if (!token) return null;
  try {
    const authHdr = { Authorization: `Bearer ${token}` };
    const [me, addrs] = await Promise.all([
      apiRequest<{ full_name?: string; phone?: string | null; email?: string | null }>(
        "GET",
        "/ecom/customer/me",
        undefined,
        authHdr,
      ),
      apiRequest<
        {
          recipient_name: string;
          phone: string;
          province: string;
          ward: string;
          street_address: string;
          is_default: boolean;
        }[]
      >("GET", "/ecom/customer/addresses", undefined, authHdr),
    ]);
    const def = addrs.find((a) => a.is_default) ?? addrs[0];
    return {
      customerName: def?.recipient_name || me.full_name || undefined,
      customerPhone: def?.phone || me.phone || undefined,
      customerEmail: me.email || undefined,
      province: def?.province || undefined,
      ward: def?.ward || undefined,
      streetAddress: def?.street_address || undefined,
    };
  } catch {
    return null;
  }
}

function toOrder(d: CheckoutOrderDto): CheckoutOrder {
  return {
    id: d.id,
    orderCode: d.order_code,
    channel: d.channel,
    status: d.status,
    statusLabel: d.status_label,
    paymentMethod: d.payment_method,
    paymentMethodLabel: d.payment_method_label,
    paymentStatus: d.payment_status,
    paymentStatusLabel: d.payment_status_label,
    paidAt: d.paid_at,
    customerName: d.customer_name,
    customerPhone: d.customer_phone,
    customerEmail: d.customer_email,
    shippingAddress: d.shipping_address,
    subtotalAmount: Number(d.subtotal_amount),
    shippingFee: Number(d.shipping_fee),
    discountAmount: Number(d.discount_amount),
    totalAmount: Number(d.total_amount),
    shippingProvider: d.shipping_provider,
    trackingNo: d.tracking_no,
    shippingStatus: d.shipping_status,
    shippingStatusLabel: d.shipping_status_label,
    shippingEvents: d.shipping_events ?? [],
    note: d.note,
    createdAt: d.created_at,
    items: (d.items ?? []).map((it) => ({
      id: it.id,
      sku: it.sku,
      productName: it.product_name,
      unit: it.unit,
      batchCode: it.batch_code,
      quantity: Number(it.quantity),
      unitPrice: Number(it.unit_price),
      lineTotal: Number(it.line_total),
      lotCodes: Array.from(new Set((it.allocations ?? []).map((a) => a.lot_code))),
    })),
    payment: d.payment
      ? {
          id: d.payment.id,
          transactionCode: d.payment.transaction_code,
          provider: d.payment.provider,
          status: d.payment.status,
          amount: Number(d.payment.amount),
          currency: d.payment.currency,
          transferContent: d.payment.transfer_content,
          qrPayload: d.payment.qr_payload,
          qrImageUrl: d.payment.qr_image_url,
          paymentUrl: d.payment.payment_url,
          bankCode: d.payment.bank_code,
          accountNo: d.payment.account_no,
          accountName: d.payment.account_name,
          paidAt: d.payment.paid_at,
        }
      : null,
  };
}

export async function fetchCheckoutCart(sessionId: string): Promise<{
  totalItems: number;
  items: CheckoutCartItem[];
}> {
  const d = await apiRequest<CheckoutCartDto>("GET", "/ecom/cart", undefined, sessionHeaders(sessionId));
  return {
    totalItems: d.total_items,
    items: (d.items ?? []).map((it) => ({
      id: it.id,
      variantId: it.variant_id,
      slug: it.slug,
      name: it.name,
      packLabel: it.pack_label,
      sku: it.sku,
      image: resolveItemImage(it.slug, it.image),
      isCombo: it.is_combo,
      unitPrice: Number(it.unit_price),
      quantity: it.quantity,
      lineTotal: Number(it.line_total),
    })),
  };
}

export async function updateCheckoutCartQty(
  sessionId: string,
  itemId: number,
  quantity: number,
): Promise<{ totalItems: number; items: CheckoutCartItem[] }> {
  const d = await apiRequest<CheckoutCartDto>(
    "PATCH",
    `/ecom/cart/items/${itemId}`,
    { quantity },
    sessionHeaders(sessionId),
  );
  return {
    totalItems: d.total_items,
    items: (d.items ?? []).map((it) => ({
      id: it.id,
      variantId: it.variant_id,
      slug: it.slug,
      name: it.name,
      packLabel: it.pack_label,
      sku: it.sku,
      image: resolveItemImage(it.slug, it.image),
      isCombo: it.is_combo,
      unitPrice: Number(it.unit_price),
      quantity: it.quantity,
      lineTotal: Number(it.line_total),
    })),
  };
}

export async function removeCheckoutCartItem(
  sessionId: string,
  itemId: number,
): Promise<{ totalItems: number; items: CheckoutCartItem[] }> {
  const d = await apiRequest<CheckoutCartDto>(
    "DELETE",
    `/ecom/cart/items/${itemId}`,
    undefined,
    sessionHeaders(sessionId),
  );
  return {
    totalItems: d.total_items,
    items: (d.items ?? []).map((it) => ({
      id: it.id,
      variantId: it.variant_id,
      slug: it.slug,
      name: it.name,
      packLabel: it.pack_label,
      sku: it.sku,
      image: resolveItemImage(it.slug, it.image),
      isCombo: it.is_combo,
      unitPrice: Number(it.unit_price),
      quantity: it.quantity,
      lineTotal: Number(it.line_total),
    })),
  };
}

export async function reserveSelectedCart(
  sessionId: string,
  itemIds?: number[],
): Promise<{ reservationToken: string; expiresAt: string; lotCodes: string[] }> {
  const payload = itemIds && itemIds.length > 0 ? { item_ids: itemIds } : undefined;
  const d = await apiRequest<CartReserveResponseDto>(
    "POST",
    "/ecom/cart/reserve",
    payload,
    sessionHeaders(sessionId),
  );
  return {
    reservationToken: d.reservation_token,
    expiresAt: d.expires_at,
    lotCodes: Array.from(new Set((d.allocations ?? []).map((a) => a.lot_code))),
  };
}

export async function calculateShippingQuotes(
  sessionId: string,
  input: {
    province: string;
    district: string;
    ward?: string;
    address?: string;
    items: { variantId: number; quantity: number }[];
    orderValue: number;
  },
): Promise<{ totalWeightGrams: number; quotes: ShippingQuote[] }> {
  const d = await apiRequest<ShippingCalculateDto>(
    "POST",
    "/ecom/shipping/calculate",
    {
      province: input.province,
      district: input.district,
      ward: input.ward || undefined,
      address: input.address || undefined,
      items: input.items.map((it) => ({ variant_id: it.variantId, quantity: it.quantity })),
      order_value: input.orderValue,
    },
    sessionHeaders(sessionId),
  );
  return {
    totalWeightGrams: d.total_weight_grams,
    quotes: (d.quotes ?? []).map((q) => ({
      provider: q.provider,
      providerName: q.provider_name,
      serviceName: q.service_name,
      fee: Number(q.fee),
      insuranceFee: Number(q.insurance_fee),
      totalFee: Number(q.total_fee),
      estimatedDays: q.estimated_days,
      mode: q.mode,
    })),
  };
}

export async function createCheckoutOrder(
  sessionId: string,
  input: {
    channel: OrderChannel;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    shippingAddress: string;
    paymentMethod: PaymentMethod;
    shippingFee: number;
    reservationToken?: string;
    itemIds?: number[];
    note?: string;
  },
): Promise<CheckoutOrder> {
  const d = await apiRequest<CheckoutOrderDto>(
    "POST",
    "/ecom/orders",
    {
      channel: input.channel,
      customer_name: input.customerName,
      customer_phone: input.customerPhone,
      customer_email: input.customerEmail || undefined,
      shipping_address: input.shippingAddress,
      payment_method: input.paymentMethod,
      shipping_fee: input.shippingFee,
      reservation_token: input.reservationToken || undefined,
      item_ids: input.itemIds && input.itemIds.length > 0 ? input.itemIds : undefined,
      note: input.note || undefined,
    },
    sessionHeaders(sessionId),
  );
  return toOrder(d);
}

export async function fetchOrderByCode(
  sessionId: string,
  orderCode: string,
): Promise<CheckoutOrder> {
  const d = await apiRequest<CheckoutOrderDto>(
    "GET",
    `/ecom/orders/${encodeURIComponent(orderCode)}`,
    undefined,
    sessionHeaders(sessionId),
  );
  return toOrder(d);
}

export async function cancelOrderByCode(
  sessionId: string,
  orderCode: string,
  note?: string,
): Promise<CheckoutOrder> {
  const d = await apiRequest<CheckoutOrderDto>(
    "POST",
    `/ecom/orders/${encodeURIComponent(orderCode)}/cancel`,
    { note: note || undefined },
    sessionHeaders(sessionId),
  );
  return toOrder(d);
}

export interface TrackOtpRequestResult {
  phone: string;
  expiresInSeconds: number;
  devOtp: string | null;
  message: string;
}

export interface TrackOrdersResult {
  phone: string;
  trackToken: string;
  orders: CheckoutOrder[];
}

export async function requestTrackOrderOtp(phone: string): Promise<TrackOtpRequestResult> {
  const d = await apiRequest<{
    phone: string;
    expires_in_seconds: number;
    dev_otp: string | null;
    message: string;
  }>("POST", "/ecom/orders/track/request-otp", { phone: phone.trim() });
  return {
    phone: d.phone,
    expiresInSeconds: d.expires_in_seconds,
    devOtp: d.dev_otp,
    message: d.message,
  };
}

export async function verifyTrackOrderOtp(
  phone: string,
  otp: string,
): Promise<TrackOrdersResult> {
  const d = await apiRequest<{
    phone: string;
    track_token: string;
    orders: CheckoutOrderDto[];
  }>("POST", "/ecom/orders/track/verify-otp", {
    phone: phone.trim(),
    otp: otp.trim(),
  });
  return {
    phone: d.phone,
    trackToken: d.track_token,
    orders: (d.orders ?? []).map(toOrder),
  };
}

export async function cancelTrackedOrder(
  orderCode: string,
  trackToken: string,
  note?: string,
): Promise<CheckoutOrder> {
  const d = await apiRequest<CheckoutOrderDto>("POST", "/ecom/orders/track/cancel", {
    order_code: orderCode.trim(),
    track_token: trackToken,
    note: note || undefined,
  });
  return toOrder(d);
}

export async function pollPaymentStatus(
  sessionId: string,
  orderCode: string,
): Promise<PaymentStatusResult> {
  const d = await apiRequest<PaymentStatusDto>(
    "GET",
    `/ecom/payments/orders/${encodeURIComponent(orderCode)}`,
    undefined,
    sessionHeaders(sessionId),
  );
  return {
    orderCode: d.order_code,
    orderStatus: d.order_status,
    orderStatusLabel: d.order_status_label,
    paymentMethod: d.payment_method,
    paymentStatus: d.payment_status,
    paidAt: d.paid_at,
    totalAmount: Number(d.total_amount),
  };
}
