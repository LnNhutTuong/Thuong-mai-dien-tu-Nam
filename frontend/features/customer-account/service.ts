import { apiRequest } from "@/shared/http";
import type {
  CustomerAddress,
  CustomerAddressDto,
  CustomerAddressFormInput,
  CustomerAuthDto,
  CustomerOrder,
  CustomerOrderDto,
  CustomerProfile,
  CustomerProfileDto,
  LoyaltyOverviewDto,
  LoyaltyTransaction,
  OtpRequestDto,
  QrScanRewardDto,
} from "./types";

export const CUSTOMER_TOKEN_KEY = "mct_customer_token_v1";
export const CUSTOMER_NAME_KEY = "mct_customer_name_v1";
export const CUSTOMER_AUTH_EVENT = "mct-customer-auth-changed";

const API_BASE = `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}/api/v1`;

export function getCustomerToken(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(CUSTOMER_TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveCustomerSession(token: string, fullName: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
    window.localStorage.setItem(CUSTOMER_NAME_KEY, fullName);
    window.localStorage.removeItem("mct_cart_selected_v1");
    window.localStorage.removeItem("mct_cart_reservation_v1");
    window.dispatchEvent(new CustomEvent(CUSTOMER_AUTH_EVENT, { detail: { fullName } }));
  } catch {
    // Bỏ qua
  }
}

export function clearCustomerSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CUSTOMER_TOKEN_KEY);
    window.localStorage.removeItem(CUSTOMER_NAME_KEY);
    // Tạo lại phiên giỏ hàng sạch khi đăng xuất để không lẫn giỏ hàng cũ sang tài khoản khác
    window.localStorage.removeItem("mct_cart_session_v1");
    window.localStorage.removeItem("mct_cart_selected_v1");
    window.localStorage.removeItem("mct_cart_reservation_v1");
    window.localStorage.setItem("mct_cart_count_v1", "0");
    window.dispatchEvent(new CustomEvent("mct-cart-updated", { detail: 0 }));
    window.dispatchEvent(new CustomEvent(CUSTOMER_AUTH_EVENT, { detail: { fullName: "" } }));
  } catch {
    // Bỏ qua
  }
}

function authHeader(): Record<string, string> {
  const token = getCustomerToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function toProfile(d: CustomerProfileDto): CustomerProfile {
  return {
    id: d.id,
    phone: d.phone,
    email: d.email,
    fullName: d.full_name,
    avatarUrl: d.avatar_url,
    oauthProvider: d.oauth_provider,
    loyaltyPoints: d.loyalty_points,
    lifetimePoints: d.lifetime_points,
    loyaltyTier: d.loyalty_tier,
    loyaltyTierLabel: d.loyalty_tier_label,
    discountPercent: d.discount_percent,
    nextTier: d.next_tier,
    nextTierLabel: d.next_tier_label,
    pointsToNextTier: d.points_to_next_tier,
    lastLoginAt: d.last_login_at,
    createdAt: d.created_at,
  };
}

function toAddress(d: CustomerAddressDto): CustomerAddress {
  return {
    id: d.id,
    label: d.label,
    recipientName: d.recipient_name,
    phone: d.phone,
    province: d.province,
    ward: d.ward,
    streetAddress: d.street_address,
    isDefault: d.is_default,
  };
}

function toOrder(d: CustomerOrderDto): CustomerOrder {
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
    totalAmount: Number(d.total_amount),
    shippingFee: Number(d.shipping_fee),
    shippingProvider: d.shipping_provider,
    trackingNo: d.tracking_no,
    shippingStatusLabel: d.shipping_status_label,
    shippingAddress: d.shipping_address,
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
    })),
  };
}

export async function requestOtp(phone: string): Promise<{
  phone: string;
  expiresInSeconds: number;
  devOtp: string | null;
  message: string;
}> {
  const d = await apiRequest<OtpRequestDto>("POST", "/ecom/auth/otp/request", { phone });
  return {
    phone: d.phone,
    expiresInSeconds: d.expires_in_seconds,
    devOtp: d.dev_otp,
    message: d.message,
  };
}

export async function verifyOtp(
  phone: string,
  otp: string,
  fullName?: string,
): Promise<{ accessToken: string; isNew: boolean; customer: CustomerProfile }> {
  const d = await apiRequest<CustomerAuthDto>("POST", "/ecom/auth/otp/verify", {
    phone,
    otp,
    full_name: fullName?.trim() || undefined,
  });
  return {
    accessToken: d.access_token,
    isNew: d.is_new_customer,
    customer: toProfile(d.customer),
  };
}

export async function oauthLogin(
  provider: "google" | "zalo",
  payload: { oauthSub: string; email?: string; fullName: string; phone?: string },
): Promise<{ accessToken: string; isNew: boolean; customer: CustomerProfile }> {
  const d = await apiRequest<CustomerAuthDto>("POST", `/ecom/auth/oauth/${provider}`, {
    oauth_sub: payload.oauthSub,
    email: payload.email || undefined,
    full_name: payload.fullName,
    phone: payload.phone || undefined,
  });
  return {
    accessToken: d.access_token,
    isNew: d.is_new_customer,
    customer: toProfile(d.customer),
  };
}

export async function fetchProfile(): Promise<CustomerProfile> {
  const d = await apiRequest<CustomerProfileDto>("GET", "/ecom/customer/me", undefined, authHeader());
  return toProfile(d);
}

export async function updateProfile(input: {
  fullName?: string;
  email?: string;
  phone?: string;
}): Promise<CustomerProfile> {
  const d = await apiRequest<CustomerProfileDto>(
    "PATCH",
    "/ecom/customer/me",
    {
      full_name: input.fullName,
      email: input.email,
      phone: input.phone,
    },
    authHeader(),
  );
  return toProfile(d);
}

export async function listAddresses(): Promise<CustomerAddress[]> {
  const rows = await apiRequest<CustomerAddressDto[]>(
    "GET",
    "/ecom/customer/addresses",
    undefined,
    authHeader(),
  );
  return rows.map(toAddress);
}

export async function createAddress(input: CustomerAddressFormInput): Promise<CustomerAddress> {
  const d = await apiRequest<CustomerAddressDto>(
    "POST",
    "/ecom/customer/addresses",
    {
      label: input.label,
      recipient_name: input.recipientName,
      phone: input.phone,
      province: input.province,
      ward: input.ward,
      street_address: input.streetAddress,
      is_default: input.isDefault,
    },
    authHeader(),
  );
  return toAddress(d);
}

export async function updateAddress(
  id: number,
  input: Partial<CustomerAddressFormInput>,
): Promise<CustomerAddress> {
  const d = await apiRequest<CustomerAddressDto>(
    "PATCH",
    `/ecom/customer/addresses/${id}`,
    {
      label: input.label,
      recipient_name: input.recipientName,
      phone: input.phone,
      province: input.province,
      ward: input.ward,
      street_address: input.streetAddress,
      is_default: input.isDefault,
    },
    authHeader(),
  );
  return toAddress(d);
}

export async function deleteAddress(id: number): Promise<void> {
  await apiRequest<void>("DELETE", `/ecom/customer/addresses/${id}`, undefined, authHeader());
}

export async function listOrders(): Promise<CustomerOrder[]> {
  const rows = await apiRequest<CustomerOrderDto[]>(
    "GET",
    "/ecom/customer/orders",
    undefined,
    authHeader(),
  );
  return rows.map(toOrder);
}

export async function downloadInvoicePdf(orderCode: string): Promise<void> {
  const token = getCustomerToken();
  const res = await fetch(
    `${API_BASE}/ecom/customer/orders/${encodeURIComponent(orderCode)}/invoice.pdf`,
    {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    },
  );
  if (!res.ok) {
    throw new Error("Không thể tải hóa đơn PDF cho đơn hàng này");
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `HoaDon-${orderCode}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

export async function fetchLoyalty(): Promise<{ transactions: LoyaltyTransaction[] }> {
  const d = await apiRequest<LoyaltyOverviewDto>(
    "GET",
    "/ecom/customer/loyalty",
    undefined,
    authHeader(),
  );
  return {
    transactions: (d.transactions ?? []).map((t) => ({
      id: t.id,
      points: t.points,
      balanceAfter: t.balance_after,
      reason: t.reason,
      referenceType: t.reference_type,
      referenceId: t.reference_id,
      createdAt: t.created_at,
    })),
  };
}

export async function claimQrScan(
  qrSerial: string,
  batchCode?: string,
): Promise<{ awarded: boolean; alreadyClaimed: boolean; pointsAdded: number; message: string }> {
  const d = await apiRequest<QrScanRewardDto>(
    "POST",
    "/ecom/customer/loyalty/qr-scan",
    {
      qr_serial: qrSerial,
      batch_code: batchCode?.trim() || undefined,
    },
    authHeader(),
  );
  return {
    awarded: d.awarded,
    alreadyClaimed: d.already_claimed,
    pointsAdded: d.points_added,
    message: d.message,
  };
}

export async function cancelCustomerOrder(orderCode: string): Promise<void> {
  await apiRequest(
    "POST",
    `/ecom/orders/${encodeURIComponent(orderCode)}/cancel`,
    {},
    authHeader(),
  );
}
