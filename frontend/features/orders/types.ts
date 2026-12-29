export type ActionResult = { ok: true } | { ok: false; error: string };

export type OrderType = "b2c" | "b2b";
export type OrderStatus = "pending" | "paid" | "confirmed" | "shipping" | "completed" | "cancelled";
export type ShippingProviderCode = "ghtk" | "ghn" | "viettelpost";

export interface OrderLotAllocationDto {
  id: number;
  lot_id: number;
  batch_id?: number | null;
  lot_code: string;
  quantity: string | number;
  status: string;
}

export interface OrderItemDto {
  id: number;
  product_id: number;
  variant_id?: number | null;
  batch_id?: number | null;
  batch_code?: string | null;
  sku: string;
  product_name: string;
  unit: string;
  quantity: string | number;
  unit_price: string | number;
  line_total: string | number;
  position: number;
  allocations: OrderLotAllocationDto[];
}

export interface OrderDto {
  id: number;
  order_code: string;
  order_type: OrderType;
  order_type_label: string;
  channel?: OrderType;
  source?: string;
  status: OrderStatus;
  status_label: string;
  is_returned?: boolean;
  payment_method?: string;
  payment_method_label?: string;
  payment_status?: string;
  payment_status_label?: string;
  paid_at?: string | null;
  customer_name: string;
  customer_phone: string | null;
  customer_email?: string | null;
  shipping_address: string | null;
  subtotal_amount?: string | number;
  shipping_fee?: string | number;
  discount_amount?: string | number;
  total_amount: string | number;
  shipping_provider?: string | null;
  tracking_no?: string | null;
  shipping_status?: string | null;
  shipping_status_label?: string | null;
  note: string | null;
  created_by_id: number | null;
  confirmed_by_id: number | null;
  confirmed_at: string | null;
  shipped_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
  items: OrderItemDto[];
}

export interface OrderLotAllocation {
  id: number;
  lotId: number;
  batchId: number | null;
  lotCode: string;
  quantity: number;
  status: string;
}

export interface OrderItem {
  id: number;
  productId: number;
  variantId: number | null;
  batchId: number | null;
  batchCode: string | null;
  sku: string;
  productName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  position: number;
  allocations: OrderLotAllocation[];
}

export interface Order {
  id: number;
  orderCode: string;
  orderType: OrderType;
  orderTypeLabel: string;
  channel: OrderType;
  source: string;
  status: OrderStatus;
  statusLabel: string;
  isReturned: boolean;
  paymentMethod: string;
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
  note: string | null;
  createdById: number | null;
  confirmedById: number | null;
  confirmedAt: string | null;
  shippedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
}

export interface ShipmentCreatedDto {
  order_id: number;
  order_code: string;
  order_status: string;
  provider: string;
  provider_name: string;
  tracking_no: string;
  shipping_status: string;
  shipping_status_label: string;
  fee: string | number;
}

export interface OrderProductOptionDto {
  id: number;
  sku: string;
  name: string;
  unit: string;
  available_quantity: string | number;
}

export interface OrderProductOption {
  id: number;
  sku: string;
  name: string;
  unit: string;
  availableQuantity: number;
}

export interface OrderPriceTier {
  minQty: number;
  tier1: number;
}

export interface OrderProductPrice {
  retailPrice: number;
  b2bTiers: OrderPriceTier[];
}

export interface OrderCreateInput {
  orderType: OrderType;
  customerName: string;
  customerPhone: string | null;
  shippingAddress: string | null;
  note: string | null;
  items: { productId: number; quantity: number; unitPrice: number }[];
}

export interface OrderRecipientInput {
  customerPhone: string;
  shippingAddress: string;
}

export interface OrderReturnInput {
  reason: string;
  restock: boolean;
  refunded: boolean;
}

export interface PickListDto {
  orders: { id: number; order_code: string; customer_name: string }[];
  lines: {
    lot_id: number;
    lot_code: string;
    batch_code: string | null;
    expiry_date: string | null;
    warehouse_name: string;
    bin_code: string | null;
    sku: string;
    product_name: string;
    unit: string;
    quantity: string | number;
    orders: { order_code: string; quantity: string | number }[];
  }[];
}

export interface PickListLine {
  lotId: number;
  lotCode: string;
  batchCode: string | null;
  expiryDate: string | null;
  warehouseName: string;
  binCode: string | null;
  sku: string;
  productName: string;
  unit: string;
  quantity: number;
  orders: { orderCode: string; quantity: number }[];
}

export interface Sender {
  name: string;
  phone: string;
  address: string;
}

export interface PickList {
  orders: { id: number; orderCode: string; customerName: string }[];
  lines: PickListLine[];
}

export interface ShipScanDto {
  required: boolean;
  complete: boolean;
  lots: {
    lot_id: number;
    lot_code: string;
    batch_code: string | null;
    expiry_date: string | null;
    warehouse_name: string;
    bin_code: string | null;
    sku: string;
    product_name: string;
    unit: string;
    quantity: string | number;
    scanned_at: string | null;
    scanned_code: string | null;
  }[];
}

export interface ShipScanLot {
  lotId: number;
  lotCode: string;
  batchCode: string | null;
  expiryDate: string | null;
  warehouseName: string;
  binCode: string | null;
  sku: string;
  productName: string;
  unit: string;
  quantity: number;
  scannedAt: string | null;
  scannedCode: string | null;
}

/** FR-ERP-10: lô nào của đơn đã quét mã xác nhận. */
export interface ShipScan {
  required: boolean;
  complete: boolean;
  lots: ShipScanLot[];
}

export interface IssueNoteDto {
  required: boolean;
  ready: boolean;
  note_no: string;
  issued_at: string | null;
  issued_by: string | null;
  lines: ShipScanDto["lots"];
}

/** FR-ERP-10: phiếu xuất kho; `ready` = đã lập và còn khớp với hàng của đơn. */
export interface IssueNote {
  required: boolean;
  ready: boolean;
  noteNo: string;
  issuedAt: string | null;
  issuedBy: string | null;
  lines: ShipScanLot[];
}
