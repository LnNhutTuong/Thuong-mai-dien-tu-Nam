import type { Order } from "./types";

// Cùng điều kiện với backend (orders/service.py), để khóa nút trước khi gửi
export const canMerge = (o: Order) =>
  o.source === "erp" &&
  (o.status === "pending" || o.status === "confirmed") &&
  o.paymentStatus === "unpaid" &&
  !o.trackingNo;

export const canEditRecipient = (o: Order) =>
  (o.status === "pending" || o.status === "confirmed" || o.status === "paid") && !o.trackingNo;

// Web chưa có mã giảm giá, nên đơn web có giảm giá bị chặn xác nhận và xuất kho
export const isHeld = (o: Order) =>
  o.source === "storefront" &&
  o.discountAmount > 0 &&
  (o.status === "pending" || o.status === "confirmed" || o.status === "paid");

export const canPick = (o: Order) => (o.status === "confirmed" || o.status === "paid") && !isHeld(o);

// Đã xuất kho mà không tạo vận đơn hãng nghĩa là trại tự giao
export const isSelfDelivery = (o: Order) =>
  (o.status === "shipping" || o.status === "completed") && !o.shippingProvider && !o.trackingNo;

// Phiếu giao hàng nội bộ chỉ dành cho đơn tự giao, không thay được vận đơn của hãng.
// Đơn đã xuất kho không sửa được địa chỉ nữa, nên vẫn cho in để ghi tay.
export const canPrintLabel = (o: Order) =>
  !o.shippingProvider &&
  !o.trackingNo &&
  ((canPick(o) && Boolean(o.shippingAddress)) || o.status === "shipping");

export const isSelectable = (o: Order) => canMerge(o) || canPick(o) || canPrintLabel(o);

const normalize = (value: string | null) => (value ?? "").trim().replace(/\s+/g, " ").toLowerCase();

const recipientKey = (o: Order) =>
  [o.orderType, o.paymentMethod, o.customerName, o.customerPhone, o.shippingAddress]
    .map(normalize)
    .join("|");

export const sameRecipient = (orders: Order[]) => new Set(orders.map(recipientKey)).size <= 1;
