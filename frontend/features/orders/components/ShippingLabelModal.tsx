"use client";

import { Alert } from "@/shared/ui/Alert";
import { Skeleton } from "@/shared/ui/Skeleton";
import { useOrderQr } from "../hooks/useOrderQr";
import { useSender } from "../hooks/useSender";
import type { Order, OrderItem, Sender } from "../types";
import { PrintModal } from "@/shared/ui/PrintModal";

// Đơn gộp có thể có hai dòng cùng một hàng: trên phiếu giao cộng lại thành một
function packingLines(items: OrderItem[]) {
  const lines = new Map<string, { key: string; name: string; unit: string; quantity: number }>();
  for (const item of items) {
    const key = `${item.productId}|${item.productName}`;
    const line = lines.get(key) ?? { key, name: item.productName, unit: item.unit, quantity: 0 };
    line.quantity += item.quantity;
    lines.set(key, line);
  }
  return [...lines.values()];
}

export function DeliverySlip({
  order,
  sender,
  qr,
}: {
  order: Order;
  sender: Sender;
  qr: string | undefined;
}) {
  const cod =
    order.paymentMethod === "cod" && order.paymentStatus !== "paid" ? order.totalAmount : 0;
  return (
    <div
      className="mb-4 w-full max-w-md border-2 border-slate-900 p-3 text-xs text-slate-900"
      style={{ breakInside: "avoid" }}
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-900 pb-2">
        <div>
          <div className="text-sm font-bold">PHIẾU GIAO HÀNG NỘI BỘ</div>
          <div className="mt-1">Không phải vận đơn của hãng vận chuyển</div>
          <div className="mt-1 font-mono text-base font-bold">{order.orderCode}</div>
        </div>
        {qr && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt="Mã QR của đơn" className="h-24 w-24" />
        )}
      </div>
      <div className="border-b border-slate-900 py-2">
        <div>
          <span className="font-semibold">Người gửi:</span> {sender.name}
        </div>
        <div>{sender.phone}</div>
        <div>{sender.address}</div>
      </div>
      <div className="border-b border-slate-900 py-2">
        <div>
          <span className="font-semibold">Người nhận:</span> {order.customerName}
        </div>
        <div className="text-base font-bold">{order.customerPhone ?? "SĐT (ghi tay): .................."}</div>
        <div className="text-sm">{order.shippingAddress ?? "Địa chỉ (ghi tay): ............................................"}</div>
      </div>
      <div className="border-b border-slate-900 py-2">
        {packingLines(order.items).map((line) => (
          <div key={line.key}>
            {line.quantity.toLocaleString("vi-VN")} {line.unit} · {line.name}
          </div>
        ))}
      </div>
      <div className="border-b border-slate-900 py-2 text-base font-bold">
        Thu hộ COD: {cod.toLocaleString("vi-VN")} đ
      </div>
      <div className="grid grid-cols-2 gap-3 pt-2 text-center">
        <div className="h-20">
          <div className="font-semibold">Người giao</div>
          <div>(ký, ghi rõ họ tên)</div>
        </div>
        <div className="h-20">
          <div className="font-semibold">Khách nhận hàng</div>
          <div>(ký, ghi rõ họ tên)</div>
        </div>
      </div>
    </div>
  );
}

export function ShippingLabelModal({ orders, onClose }: { orders: Order[]; onClose: () => void }) {
  const qrByOrder = useOrderQr(orders);
  const { sender, error } = useSender();

  return (
    <PrintModal
      title={`Phiếu giao hàng nội bộ (${orders.length})`}
      ready={qrByOrder !== null && sender !== null}
      onClose={onClose}
    >
      {error ? (
        <Alert message={error} />
      ) : sender ? (
        orders.map((order) => (
          <DeliverySlip key={order.id} order={order} sender={sender} qr={qrByOrder?.[order.id]} />
        ))
      ) : (
        <Skeleton className="h-24 w-full" />
      )}
    </PrintModal>
  );
}
