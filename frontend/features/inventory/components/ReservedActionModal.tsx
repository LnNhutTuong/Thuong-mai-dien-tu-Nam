"use client";

import { useState, type FormEvent } from "react";
import { notify } from "@/shared/toast";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { TextField } from "@/shared/ui/TextField";
import type { ActionResult, InventoryLot, LotReservationInput } from "../types";

export interface ReservedActionModalProps {
  mode: "consume" | "release";
  lot: InventoryLot;
  onSubmit: (lotId: number, input: LotReservationInput) => Promise<ActionResult>;
  onClose: () => void;
}

export function ReservedActionModal({
  mode,
  lot,
  onSubmit,
  onClose,
}: ReservedActionModalProps) {
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [quantityError, setQuantityError] = useState<string | undefined>();

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const qty = Number(quantity);
    if (!quantity.trim() || !Number.isFinite(qty) || qty <= 0) {
      const msg = "Số lượng phải lớn hơn 0";
      setQuantityError(msg);
      notify.error("Thông tin chưa hợp lệ", msg);
      return;
    }
    if (qty > lot.reservedQuantity) {
      const msg = `Không được vượt quá lượng đang giữ chỗ (${lot.reservedQuantity.toLocaleString("vi-VN")} ${lot.unit})`;
      setQuantityError(msg);
      notify.error("Thông tin chưa hợp lệ", msg);
      return;
    }

    setQuantityError(undefined);
    setSaving(true);
    const result = await onSubmit(lot.id, { quantity: qty, note: note.trim() || null });
    setSaving(false);
    if (result.ok) onClose();
  }

  return (
    <Modal
      title={mode === "consume" ? `Xuất từ giữ chỗ · ${lot.lotCode}` : `Hủy giữ chỗ · ${lot.lotCode}`}
      onClose={onClose}
      className="max-w-md"
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <div className="font-medium text-slate-900">{lot.productName}</div>
          <div className="mt-0.5">
            Đang giữ chỗ:{" "}
            <strong className="text-amber-700">
              {lot.reservedQuantity.toLocaleString("vi-VN")} {lot.unit}
            </strong>
          </div>
          <div className="mt-0.5">Chỉ thao tác được phần giữ thủ công, không gồm đơn hàng/giỏ hàng.</div>
        </div>

        <TextField
          label={`Số lượng (${lot.unit})`}
          type="number"
          min="0.000001"
          step="any"
          required
          value={quantity}
          error={quantityError}
          onChange={(e) => {
            setQuantity(e.target.value);
            setQuantityError(undefined);
          }}
        />

        <TextField
          label="Ghi chú"
          placeholder={mode === "consume" ? "Giao hàng, xuất sử dụng..." : "Hủy đơn, điều chỉnh giữ chỗ..."}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Đóng
          </Button>
          <Button type="submit" disabled={saving}>
            {saving
              ? "Đang xử lý..."
              : mode === "consume"
                ? "Xác nhận xuất kho"
                : "Xác nhận hủy giữ chỗ"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
