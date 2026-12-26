export type PaymentMethod = "vietqr" | "vnpay" | "momo" | "cod";
export type OrderChannel = "b2c" | "b2b";
export type ShippingProviderCode = "ghtk" | "ghn" | "viettelpost";

// ---------------- Backend DTOs (snake_case) ----------------
export interface CheckoutCartItemDto {
  id: number;
  variant_id: number;
  product_id: number;
  ecom_product_id: number;
  slug: string;
  name: string;
  pack_label: string;
  sku: string;
  image: string | null;
  is_combo: boolean;
  unit_price: string | number;
  quantity: number;
  line_total: string | number;
}

export interface CheckoutCartDto {
  session_id: string | null;
  customer_id: number | null;
  total_items: number;
  subtotal: string | number;
  items: CheckoutCartItemDto[];
}

export interface CartReserveResponseDto {
  reservation_token: string;
  expires_at: string;
  ttl_seconds: number;
  allocations: { lot_code: string }[];
}

export interface ShippingQuoteDto {
  provider: ShippingProviderCode;
  provider_name: string;
  service_name: string;
  fee: string | number;
  insurance_fee: string | number;
  total_fee: string | number;
  estimated_days: string;
  mode: "live" | "sandbox";
}

export interface ShippingCalculateDto {
  total_weight_grams: number;
  province: string;
  district: string;
  quotes: ShippingQuoteDto[];
}

export interface OrderPaymentSummaryDto {
  id: number;
  transaction_code: string;
  provider: PaymentMethod;
  status: string;
  amount: string | number;
  currency: string;
  transfer_content: string | null;
  qr_payload: string | null;
  qr_image_url: string | null;
  payment_url: string | null;
  bank_code: string | null;
  account_no: string | null;
  account_name: string | null;
  paid_at: string | null;
}

export interface CheckoutOrderItemDto {
  id: number;
  product_id: number;
  variant_id: number | null;
  batch_id: number | null;
  batch_code: string | null;
  sku: string;
  product_name: string;
  unit: string;
  quantity: string | number;
  unit_price: string | number;
  line_total: string | number;
  allocations: { id: number; lot_code: string; quantity: string | number; status: string }[];
}

export interface ShippingEventDto {
  status: string;
  status_label?: string;
  raw_status?: string;
  description?: string;
  location?: string | null;
  timestamp?: string;
  provider?: string;
}

export interface CheckoutOrderDto {
  id: number;
  order_code: string;
  channel: OrderChannel;
  status: string;
  status_label: string;
  payment_method: PaymentMethod;
  payment_method_label: string;
  payment_status: string;
  payment_status_label: string;
  paid_at: string | null;
  customer_name: string;
  customer_phone: string | null;
  customer_email: string | null;
  shipping_address: string | null;
  subtotal_amount: string | number;
  shipping_fee: string | number;
  discount_amount: string | number;
  total_amount: string | number;
  shipping_provider: string | null;
  tracking_no: string | null;
  shipping_status: string | null;
  shipping_status_label: string | null;
  shipping_events: ShippingEventDto[];
  note: string | null;
  created_at: string;
  items: CheckoutOrderItemDto[];
  payment: OrderPaymentSummaryDto | null;
}

export interface PaymentStatusDto {
  order_id: number;
  order_code: string;
  order_status: string;
  order_status_label: string;
  payment_method: PaymentMethod;
  payment_status: string;
  paid_at: string | null;
  total_amount: string | number;
}

// ---------------- UI Types (camelCase) ----------------
export interface CheckoutCartItem {
  id: number;
  variantId: number;
  slug: string;
  name: string;
  packLabel: string;
  sku: string;
  image: string;
  isCombo: boolean;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface ShippingQuote {
  provider: ShippingProviderCode;
  providerName: string;
  serviceName: string;
  fee: number;
  insuranceFee: number;
  totalFee: number;
  estimatedDays: string;
  mode: "live" | "sandbox";
}

export interface CheckoutAddressForm {
  channel: OrderChannel;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  province: string;
  district: string;
  ward: string;
  streetAddress: string;
  note: string;
}

export type CheckoutAddressErrors = Partial<Record<keyof CheckoutAddressForm, string>>;

export interface OrderPaymentSummary {
  id: number;
  transactionCode: string;
  provider: PaymentMethod;
  status: string;
  amount: number;
  currency: string;
  transferContent: string | null;
  qrPayload: string | null;
  qrImageUrl: string | null;
  paymentUrl: string | null;
  bankCode: string | null;
  accountNo: string | null;
  accountName: string | null;
  paidAt: string | null;
}

export interface CheckoutOrderItem {
  id: number;
  sku: string;
  productName: string;
  unit: string;
  batchCode: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  lotCodes: string[];
}

export interface CheckoutOrder {
  id: number;
  orderCode: string;
  channel: OrderChannel;
  status: string;
  statusLabel: string;
  paymentMethod: PaymentMethod;
  paymentMethodLabel: string;
  paymentStatus: string;
  paymentStatusLabel: string;
  paidAt: string | null;
  customerName: string;
  customerPhone: string | null;
  customerEmail: string | null;
  shippingAddress: string | null;
  subtotalAmount: number;
  shippingFee: number;
  discountAmount: number;
  totalAmount: number;
  shippingProvider: string | null;
  trackingNo: string | null;
  shippingStatus: string | null;
  shippingStatusLabel: string | null;
  shippingEvents: ShippingEventDto[];
  note: string | null;
  createdAt: string;
  items: CheckoutOrderItem[];
  payment: OrderPaymentSummary | null;
}

export interface PaymentStatusResult {
  orderCode: string;
  orderStatus: string;
  orderStatusLabel: string;
  paymentMethod: PaymentMethod;
  paymentStatus: string;
  paidAt: string | null;
  totalAmount: number;
}
