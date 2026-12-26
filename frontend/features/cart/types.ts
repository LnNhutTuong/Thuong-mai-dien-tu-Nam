// DTO khớp JSON Backend (snake_case)
export interface CartItemDto {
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

export interface CartDto {
  session_id: string | null;
  customer_id: number | null;
  total_items: number;
  subtotal: string | number;
  items: CartItemDto[];
}

export interface ReservedAllocationDto {
  id: number;
  variant_id: number;
  product_id: number;
  sku: string;
  lot_id: number;
  lot_code: string;
  quantity: string | number;
  expires_at: string;
}

export interface CartReserveDto {
  reservation_token: string;
  expires_at: string;
  ttl_seconds: number;
  allocations: ReservedAllocationDto[];
}

// Type dùng trong UI (camelCase)
export interface CartItem {
  id: number;
  variantId: number;
  productId: number;
  ecomProductId: number;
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

export interface CartState {
  sessionId: string | null;
  customerId: number | null;
  totalItems: number;
  subtotal: number;
  items: CartItem[];
}

export interface CartReservation {
  reservationToken: string;
  expiresAt: string;
  ttlSeconds: number;
  lotCodes: string[];
}
