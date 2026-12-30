export type LoyaltyTierCode = "dong" | "bac" | "vang" | "kim_cuong";

// ---------------- Backend DTOs (snake_case) ----------------
export interface OtpRequestDto {
  sent: boolean;
  phone: string;
  expires_in_seconds: number;
  dev_otp: string | null;
  message: string;
}

export interface CustomerProfileDto {
  id: number;
  phone: string | null;
  email: string | null;
  full_name: string;
  avatar_url: string | null;
  oauth_provider: string | null;
  loyalty_points: number;
  lifetime_points: number;
  loyalty_tier: LoyaltyTierCode;
  loyalty_tier_label: string;
  discount_percent: number;
  next_tier: LoyaltyTierCode | null;
  next_tier_label: string | null;
  points_to_next_tier: number;
  last_login_at: string | null;
  created_at: string;
}

export interface CustomerAuthDto {
  access_token: string;
  token_type: string;
  is_new_customer: boolean;
  customer: CustomerProfileDto;
}

export interface CustomerAddressDto {
  id: number;
  label: string;
  recipient_name: string;
  phone: string;
  province: string;
  ward: string;
  street_address: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface LoyaltyTransactionDto {
  id: number;
  points: number;
  balance_after: number;
  reason: string;
  reference_type: string;
  reference_id: string | null;
  created_at: string;
}

export interface LoyaltyOverviewDto {
  summary: {
    tier: LoyaltyTierCode;
    tier_label: string;
    discount_percent: number;
    loyalty_points: number;
    lifetime_points: number;
    next_tier: LoyaltyTierCode | null;
    next_tier_label: string | null;
    points_to_next_tier: number;
  };
  transactions: LoyaltyTransactionDto[];
}

export interface QrScanRewardDto {
  awarded: boolean;
  already_claimed: boolean;
  points_added: number;
  loyalty_points: number;
  lifetime_points: number;
  loyalty_tier: LoyaltyTierCode;
  loyalty_tier_label: string;
  message: string;
}

export interface CustomerOrderItemDto {
  id: number;
  sku: string;
  product_name: string;
  unit: string;
  batch_code: string | null;
  quantity: string | number;
  unit_price: string | number;
  line_total: string | number;
}

export interface CustomerOrderDto {
  id: number;
  order_code: string;
  channel: string;
  status: string;
  status_label: string;
  payment_method: string;
  payment_method_label: string;
  payment_status: string;
  payment_status_label: string;
  total_amount: string | number;
  shipping_fee: string | number;
  shipping_provider: string | null;
  tracking_no: string | null;
  shipping_status_label: string | null;
  shipping_address: string | null;
  created_at: string;
  items: CustomerOrderItemDto[];
}

// ---------------- UI Types (camelCase) ----------------
export interface CustomerProfile {
  id: number;
  phone: string | null;
  email: string | null;
  fullName: string;
  avatarUrl: string | null;
  oauthProvider: string | null;
  loyaltyPoints: number;
  lifetimePoints: number;
  loyaltyTier: LoyaltyTierCode;
  loyaltyTierLabel: string;
  discountPercent: number;
  nextTier: LoyaltyTierCode | null;
  nextTierLabel: string | null;
  pointsToNextTier: number;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface CustomerAddress {
  id: number;
  label: string;
  recipientName: string;
  phone: string;
  province: string;
  ward: string;
  streetAddress: string;
  isDefault: boolean;
}

export interface CustomerAddressFormInput {
  label: string;
  recipientName: string;
  phone: string;
  province: string;
  ward: string;
  streetAddress: string;
  isDefault: boolean;
}

export interface LoyaltyTransaction {
  id: number;
  points: number;
  balanceAfter: number;
  reason: string;
  referenceType: string;
  referenceId: string | null;
  createdAt: string;
}

export interface CustomerOrderItem {
  id: number;
  sku: string;
  productName: string;
  unit: string;
  batchCode: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface CustomerOrder {
  id: number;
  orderCode: string;
  channel: string;
  status: string;
  statusLabel: string;
  paymentMethod: string;
  paymentMethodLabel: string;
  paymentStatus: string;
  paymentStatusLabel: string;
  totalAmount: number;
  shippingFee: number;
  shippingProvider: string | null;
  trackingNo: string | null;
  shippingStatusLabel: string | null;
  shippingAddress: string | null;
  createdAt: string;
  items: CustomerOrderItem[];
}
