"use client";

import { Alert } from "@/shared/ui/Alert";
import { PrintModal } from "@/shared/ui/PrintModal";
import { Skeleton } from "@/shared/ui/Skeleton";
import { isSelfDelivery } from "../eligibility";
import { useIssueNote } from "../hooks/useIssueNote";
import { useOrderQr } from "../hooks/useOrderQr";
import { useSender } from "../hooks/useSender";
import type { IssueNote, Order } from "../types";
import { DeliverySlip } from "./ShippingLabelModal";

const cell = "border border-slate-400 px-2 py-1.5 align-top";

const formatDate = (value: string | null) => (value ? value.split("-").reverse().join("/") : "—");

const formatTime = (value: string) =>
  new Date(value).toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

function deliveryMethod(order: Order) {
  if (order.trackingNo || order.shippingProvider) {
    return `Hãng vận chuyển ${order.shippingProvider?.toUpperCase() ?? ""} · Mã vận đơn ${order.trackingNo ?? "—"}`;
  }
  if (isSelfDelivery(order)) return "Trại tự giao (giao hàng nội bộ)";
  // chưa xuất kho nên chưa biết giao bằng cách nào: chừa ô đánh dấu tay
  return "☐ Trại tự giao     ☐ Hãng vận chuyển: ........................";
}

function IssueSheet({ note, order }: { note: IssueNote; order: Order }) {
  return (
    <div className="px-px text-xs text-slate-900">
      <div className="text-base font-bold">PHIẾU XUẤT KHO</div>
      <div>Mekong Green AI · Phiếu nội bộ, không phải hóa đơn</div>
      <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1">
        <div>
          Số phiếu: <span className="font-mono font-semibold">{note.noteNo}</span>
        </div>
        <div>
          Đơn hàng: <span className="font-mono font-semibold">{order.orderCode}</span>
        </div>
        <div>
          Lập phiếu:{" "}
          {note.issuedAt
            ? `${formatTime(note.issuedAt)}${note.issuedBy ? ` · ${note.issuedBy}` : ""}`
            : "—"}
        </div>
        <div>Xuất kho: {order.shippedAt ? formatTime(order.shippedAt) : "........ giờ, ngày ........"}</div>
        <div className="col-span-2">
          Người nhận: {order.customerName}
          {order.customerPhone ? ` · ${order.customerPhone}` : ""}
          {order.shippingAddress ? ` · ${order.shippingAddress}` : ""}
        </div>
        <div className="col-span-2 whitespace-pre-wrap font-semibold">Hình thức giao: {deliveryMethod(order)}</div>
      </div>
      <table className="mt-3 w-full border-collapse text-left">
        <thead>
          <tr>
            <th className={cell}>Hàng hóa</th>
            <th className={cell}>Mã lô</th>
            <th className={cell}>HSD</th>
            <th className={cell}>Kho · Kệ</th>
            <th className={cell}>Số lượng</th>
          </tr>
        </thead>
        <tbody>
          {note.lines.map((line) => (
            <tr key={line.lotId} style={{ breakInside: "avoid" }}>
              <td className={cell}>
                {line.productName}
                <div className="font-mono">{line.sku}</div>
              </td>
              <td className={`${cell} font-mono font-semibold`}>
                {line.lotCode}
                {line.batchCode && <div className="font-normal">Lô SX: {line.batchCode}</div>}
              </td>
              <td className={cell}>{formatDate(line.expiryDate)}</td>
              <td className={cell}>
                {line.warehouseName} · {line.binCode ?? "Chưa xếp kệ"}
              </td>
              <td className={`${cell} whitespace-nowrap text-right text-sm font-bold`}>
                {line.quantity.toLocaleString("vi-VN")} {line.unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 grid grid-cols-3 gap-3 text-center" style={{ breakInside: "avoid" }}>
        {["Người lập phiếu", "Thủ kho", "Người nhận hàng"].map((role) => (
          <div key={role} className="h-24">
            <div className="font-semibold">{role}</div>
            <div>(ký, ghi rõ họ tên)</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export interface IssueNoteModalProps {
  order: Order;
  /** In kèm phiếu giao hàng nội bộ (đơn trại tự giao). */
  withDelivery: boolean;
  onClose: () => void;
}

export function IssueNoteModal({ order, withDelivery, onClose }: IssueNoteModalProps) {
  const { data, error } = useIssueNote(order.id, { enabled: true, live: false });
  const { sender, error: senderError } = useSender();
  const qrByOrder = useOrderQr([order]);
  const failed = error ?? (withDelivery ? senderError : null);
  const ready = Boolean(data) && (!withDelivery || (sender !== null && qrByOrder !== null));

  return (
    <PrintModal
      title={withDelivery ? "Phiếu xuất kho và phiếu giao hàng" : "Phiếu xuất kho"}
      ready={ready}
      onClose={onClose}
    >
      {failed ? (
        <Alert message={failed} />
      ) : ready && data ? (
        <>
          <IssueSheet note={data} order={order} />
          {withDelivery && sender && (
            <div className="mt-6" style={{ breakBefore: "page" }}>
              <DeliverySlip order={order} sender={sender} qr={qrByOrder?.[order.id]} />
            </div>
          )}
        </>
      ) : (
        <Skeleton className="h-24 w-full" />
      )}
    </PrintModal>
  );
}
