"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/Button";
import type { ActionResult, Order, OrderReturnInput } from "../types";

export interface OrderReturnFormProps {
  order: Order;
  onSubmit: (input: OrderReturnInput) => Promise<ActionResult>;
  onCancel: () => void;
}

export function OrderReturnForm({ order, onSubmit, onCancel }: OrderReturnFormProps) {
  const [reason, setReason] = useState("");
  const [restock, setRestock] = useState(true);
  const [refunded, setRefunded] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await onSubmit({ reason: reason.trim(), restock, refunded });
    setBusy(false);
    if (result.ok) onCancel();
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-xs text-slate-800"
    >
      <div className="font-semibold">Hoàn hàng cả đơn</div>
      <input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={500}
        required
        placeholder="Lý do hoàn (khách từ chối nhận, hàng lỗi...)"
        aria-label="Lý do hoàn hàng"
        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5"
      />
      <label className="flex items-center gap-2">
        <input type="radio" checked={restock} onChange={() => setRestock(true)} />
        Hàng còn tốt: nhập lại đúng lô đã xuất
      </label>
      <label className="flex items-center gap-2">
        <input type="radio" checked={!restock} onChange={() => setRestock(false)} />
        Hàng hỏng: không nhập lại kho
      </label>
      {order.paymentStatus === "paid" && (
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={refunded} onChange={(e) => setRefunded(e.target.checked)} />
          Đã trả lại tiền cho khách
        </label>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="danger" disabled={busy || !reason.trim()}>
          {busy ? "Đang lưu..." : "Xác nhận hoàn hàng"}
        </Button>
        <Button size="sm" variant="neutral" disabled={busy} onClick={onCancel}>
          Thôi
        </Button>
      </div>
    </form>
  );
}
