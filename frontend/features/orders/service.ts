import { apiRequest } from "@/shared/http";
import type {
  Order,
  OrderCreateInput,
  OrderDto,
  OrderProductOption,
  OrderProductOptionDto,
  OrderProductPrice,
} from "./types";

function toOrder(dto: OrderDto): Order {
  return {
    id: dto.id,
    orderCode: dto.order_code,
    orderType: dto.order_type,
    orderTypeLabel: dto.order_type_label,
    status: dto.status,
    statusLabel: dto.status_label,
    customerName: dto.customer_name,
    customerPhone: dto.customer_phone,
    shippingAddress: dto.shipping_address,
    totalAmount: Number(dto.total_amount),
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

/** Lấy bảng giá tham chiếu từ API công khai của P1 (không tạo phụ thuộc backend P2 -> P1). */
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
  return (await apiRequest<OrderDto[]>("GET", "/orders")).map(toOrder);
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
  return toOrder(await apiRequest<OrderDto>("POST", `/orders/${id}/confirm`, {}));
}

export async function shipOrder(id: number): Promise<Order> {
  return toOrder(await apiRequest<OrderDto>("POST", `/orders/${id}/ship`, {}));
}

export async function completeOrder(id: number): Promise<Order> {
  return toOrder(await apiRequest<OrderDto>("POST", `/orders/${id}/complete`));
}

export async function cancelOrder(id: number): Promise<Order> {
  return toOrder(await apiRequest<OrderDto>("POST", `/orders/${id}/cancel`, {}));
}

export async function deleteOrder(id: number): Promise<void> {
  await apiRequest<void>("DELETE", `/orders/${id}`);
}
