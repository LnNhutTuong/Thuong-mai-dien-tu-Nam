import { apiRequest } from "@/shared/http";
import type {
  Order,
  OrderCreateInput,
  OrderDto,
  OrderProductOption,
  OrderProductOptionDto,
  OrderProductPrice,
  OrderRecipientInput,
  OrderReturnInput,
  PickList,
  PickListDto,
  ShipmentCreatedDto,
  ShippingProviderCode,
  ShipScan,
  ShipScanDto,
  ShipScanLot,
  IssueNote,
  IssueNoteDto,
  Sender,
} from "./types";

function toOrder(dto: OrderDto): Order {
  return {
    id: dto.id,
    orderCode: dto.order_code,
    orderType: dto.order_type,
    orderTypeLabel: dto.order_type_label,
    channel: dto.channel ?? dto.order_type,
    source: dto.source ?? "erp",
    status: dto.status,
    statusLabel: dto.status_label,
    isReturned: dto.is_returned ?? false,
    paymentMethod: dto.payment_method ?? "cod",
    paymentMethodLabel: dto.payment_method_label ?? (dto.payment_method ?? "COD"),
    paymentStatus: dto.payment_status ?? "unpaid",
    paymentStatusLabel: dto.payment_status_label ?? "Chưa thanh toán",
    paidAt: dto.paid_at ?? null,
    customerName: dto.customer_name,
    customerPhone: dto.customer_phone,
    customerEmail: dto.customer_email ?? null,
    shippingAddress: dto.shipping_address,
    subtotalAmount: Number(dto.subtotal_amount ?? dto.total_amount),
    shippingFee: Number(dto.shipping_fee ?? 0),
    discountAmount: Number(dto.discount_amount ?? 0),
    totalAmount: Number(dto.total_amount),
    shippingProvider: dto.shipping_provider ?? null,
    trackingNo: dto.tracking_no ?? null,
    shippingStatus: dto.shipping_status ?? null,
    shippingStatusLabel: dto.shipping_status_label ?? null,
    note: dto.note,
    createdById: dto.created_by_id,
    confirmedById: dto.confirmed_by_id,
    confirmedAt: dto.confirmed_at,
    shippedAt: dto.shipped_at,
    completedAt: dto.completed_at,
    cancelledAt: dto.cancelled_at,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
    items: dto.items.map((it) => ({
      id: it.id,
      productId: it.product_id,
      variantId: it.variant_id ?? null,
      batchId: it.batch_id ?? null,
      batchCode: it.batch_code ?? null,
      sku: it.sku,
      productName: it.product_name,
      unit: it.unit,
      quantity: Number(it.quantity),
      unitPrice: Number(it.unit_price),
      lineTotal: Number(it.line_total),
      position: it.position,
      allocations: it.allocations.map((a) => ({
        id: a.id,
        lotId: a.lot_id,
        batchId: a.batch_id ?? null,
        lotCode: a.lot_code,
        quantity: Number(a.quantity),
        status: a.status,
      })),
    })),
  };
}

export async function listOrderProducts(): Promise<OrderProductOption[]> {
  return (await apiRequest<OrderProductOptionDto[]>("GET", "/orders/products")).map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    unit: p.unit,
    availableQuantity: Number(p.available_quantity),
  }));
}

interface EcomCatalogProductDto {
  variants?: {
    product_id: number;
    retail_price: string | number;
    is_active: boolean;
    b2b_tiers?: { min_qty: number; tier_1: string | number }[];
  }[];
}

export async function listOrderPriceMap(): Promise<Record<number, OrderProductPrice>> {
  try {
    const ecomProducts = await apiRequest<EcomCatalogProductDto[]>("GET", "/ecom/products");
    const map: Record<number, OrderProductPrice> = {};
    for (const ep of ecomProducts) {
      for (const v of ep.variants ?? []) {
        if (!v.is_active || map[v.product_id]) continue;
        map[v.product_id] = {
          retailPrice: Number(v.retail_price),
          b2bTiers: (v.b2b_tiers ?? [])
            .map((t) => ({ minQty: t.min_qty, tier1: Number(t.tier_1) }))
            .sort((a, b) => a.minQty - b.minQty),
        };
      }
    }
    return map;
  } catch {
    return {};
  }
}

export async function listOrders(): Promise<Order[]> {
  return (await apiRequest<OrderDto[]>("GET", "/admin/orders")).map(toOrder);
}

export async function createOrder(input: OrderCreateInput): Promise<Order> {
  return toOrder(
    await apiRequest<OrderDto>("POST", "/orders", {
      order_type: input.orderType,
      customer_name: input.customerName,
      customer_phone: input.customerPhone,
      shipping_address: input.shippingAddress,
      note: input.note,
      items: input.items.map((it) => ({
        product_id: it.productId,
        quantity: it.quantity,
        unit_price: it.unitPrice,
      })),
    }),
  );
}

export async function confirmOrder(id: number): Promise<Order> {
  return toOrder(await apiRequest<OrderDto>("POST", `/admin/orders/${id}/confirm`, {}));
}

export async function createOrderShipment(
  id: number,
  provider: ShippingProviderCode,
): Promise<ShipmentCreatedDto> {
  return apiRequest<ShipmentCreatedDto>("POST", `/admin/orders/${id}/create-shipment`, {
    provider,
  });
}

export async function shipOrder(id: number): Promise<Order> {
  return toOrder(await apiRequest<OrderDto>("POST", `/admin/orders/${id}/ship`, {}));
}

export async function completeOrder(id: number): Promise<Order> {
  return toOrder(await apiRequest<OrderDto>("POST", `/admin/orders/${id}/complete`));
}

export async function cancelOrder(id: number): Promise<Order> {
  return toOrder(await apiRequest<OrderDto>("POST", `/admin/orders/${id}/cancel`, {}));
}

export async function deleteOrder(id: number): Promise<void> {
  await apiRequest<void>("DELETE", `/orders/${id}`);
}

export async function mergeOrders(orderIds: number[]): Promise<Order> {
  return toOrder(await apiRequest<OrderDto>("POST", "/orders/merge", { order_ids: orderIds }));
}

export async function updateRecipient(id: number, input: OrderRecipientInput): Promise<Order> {
  return toOrder(
    await apiRequest<OrderDto>("PATCH", `/orders/${id}/recipient`, {
      customer_phone: input.customerPhone,
      shipping_address: input.shippingAddress,
    }),
  );
}

export async function returnOrder(id: number, input: OrderReturnInput): Promise<Order> {
  return toOrder(await apiRequest<OrderDto>("POST", `/orders/${id}/return`, input));
}

export async function refundOrder(id: number): Promise<Order> {
  return toOrder(await apiRequest<OrderDto>("POST", `/orders/${id}/refund`, {}));
}

export async function getSender(): Promise<Sender> {
  return apiRequest<Sender>("GET", "/orders/sender");
}

export async function getPickList(orderIds: number[]): Promise<PickList> {
  const query = orderIds.map((id) => `ids=${id}`).join("&");
  const dto = await apiRequest<PickListDto>("GET", `/orders/pick-list?${query}`);
  return {
    orders: dto.orders.map((o) => ({ id: o.id, orderCode: o.order_code, customerName: o.customer_name })),
    lines: dto.lines.map((l) => ({
      lotId: l.lot_id,
      lotCode: l.lot_code,
      batchCode: l.batch_code,
      expiryDate: l.expiry_date,
      warehouseName: l.warehouse_name,
      binCode: l.bin_code,
      sku: l.sku,
      productName: l.product_name,
      unit: l.unit,
      quantity: Number(l.quantity),
      orders: l.orders.map((s) => ({ orderCode: s.order_code, quantity: Number(s.quantity) })),
    })),
  };
}

function toShipScanLot(l: ShipScanDto["lots"][number]): ShipScanLot {
  return {
    lotId: l.lot_id,
    lotCode: l.lot_code,
    batchCode: l.batch_code,
    expiryDate: l.expiry_date,
    warehouseName: l.warehouse_name,
    binCode: l.bin_code,
    sku: l.sku,
    productName: l.product_name,
    unit: l.unit,
    quantity: Number(l.quantity),
    scannedAt: l.scanned_at,
    scannedCode: l.scanned_code,
  };
}

function toShipScan(dto: ShipScanDto): ShipScan {
  return { required: dto.required, complete: dto.complete, lots: dto.lots.map(toShipScanLot) };
}

function toIssueNote(dto: IssueNoteDto): IssueNote {
  return {
    required: dto.required,
    ready: dto.ready,
    noteNo: dto.note_no,
    issuedAt: dto.issued_at,
    issuedBy: dto.issued_by,
    lines: dto.lines.map(toShipScanLot),
  };
}

export async function getShipScan(orderId: number): Promise<ShipScan> {
  return toShipScan(await apiRequest<ShipScanDto>("GET", `/admin/orders/${orderId}/scan`));
}

export async function scanShipCode(orderId: number, code: string): Promise<ShipScan> {
  return toShipScan(await apiRequest<ShipScanDto>("POST", `/admin/orders/${orderId}/scan`, { code }));
}

export async function getIssueNote(orderId: number): Promise<IssueNote> {
  return toIssueNote(await apiRequest<IssueNoteDto>("GET", `/admin/orders/${orderId}/issue-note`));
}

export async function createIssueNote(orderId: number): Promise<IssueNote> {
  return toIssueNote(await apiRequest<IssueNoteDto>("POST", `/admin/orders/${orderId}/issue-note`));
}
