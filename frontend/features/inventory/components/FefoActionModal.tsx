"use client";

import { useMemo, useState, type FormEvent } from "react";
import { notify } from "@/shared/toast";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField, type SelectOption } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import type {
  ActionResult,
  FefoActionInput,
  InventoryFormOptions,
  InventoryLot,
} from "../types";

export interface FefoActionModalProps {
  mode: "issue" | "reserve";
  lots: readonly InventoryLot[];
  options: InventoryFormOptions;
  onSubmit: (input: FefoActionInput) => Promise<ActionResult>;
  onClose: () => void;
}

type FieldErrors = Partial<Record<"productId" | "quantity", string>>;

export function FefoActionModal({
  mode,
  lots,
  options,
  onSubmit,
  onClose,
}: FefoActionModalProps) {
  const [productId, setProductId] = useState(
    options.products[0] ? String(options.products[0].id) : "",
  );
  const [warehouseId, setWarehouseId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const selectedProduct = useMemo(
    () => options.products.find((p) => String(p.id) === productId) ?? null,
    [options.products, productId],
  );

  const today = new Date().toISOString().slice(0, 10);
  const availableLots = useMemo(() => {
    return lots.filter((l) => {
      if (String(l.productId) !== productId) return false;
      if (warehouseId && String(l.warehouseId) !== warehouseId) return false;
      // hàng kho lỗi/hủy chỉ xuất được khi chọn đích danh kho đó
      if (l.warehouseKind === "defective" && !warehouseId) return false;
      if (l.availableQuantity <= 0) return false;
      if (l.expiryDate && l.expiryDate <= today) return false;
      return true;
    });
  }, [lots, productId, warehouseId, today]);

  const totalAvailable = useMemo(
    () => availableLots.reduce((sum, l) => sum + l.availableQuantity, 0),
    [availableLots],
  );

  const productOptions: SelectOption[] = options.products.map((p) => ({
    value: String(p.id),
    label: `${p.sku} · ${p.name} (${p.unit})`,
  }));

  // giữ chỗ không cho chọn kho lỗi/hủy; xuất thì cho, để xuất hủy
  const warehouseOptions: SelectOption[] = [
    { value: "", label: "Tất cả kho (trừ kho lỗi/hủy)" },
    ...options.warehouses
      .filter((w) => mode === "issue" || w.kind !== "defective")
      .map((w) => ({ value: String(w.id), label: `${w.code} · ${w.name}` })),
  ];

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const nextErrors: FieldErrors = {};
    if (!productId) nextErrors.productId = "Vui lòng chọn hàng hóa";
    const qty = Number(quantity);
    if (!quantity.trim() || !Number.isFinite(qty) || qty <= 0) {
      nextErrors.quantity = "Số lượng phải lớn hơn 0";
    } else if (qty > totalAvailable) {
      nextErrors.quantity = `Không đủ tồn khả dụng còn hạn (hiện có ${totalAvailable.toLocaleString("vi-VN")} ${selectedProduct?.unit ?? ""})`;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      notify.error("Thông tin chưa hợp lệ", Object.values(nextErrors)[0]);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    const result = await onSubmit({
      productId: Number(productId),
      quantity: qty,
      warehouseId: warehouseId ? Number(warehouseId) : null,
      note: note.trim() || null,
    });
    setSaving(false);
    if (result.ok) onClose();
  }

  return (
    <Modal
      title={mode === "issue" ? "Xuất kho theo FEFO" : "Giữ chỗ tồn kho (FEFO)"}
      description="Hệ thống tự ưu tiên lấy từ lô còn hạn có Hạn sử dụng gần nhất."
      onClose={onClose}
      className="max-w-xl"
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <SelectField
          label="Hàng hóa"
          required
          options={productOptions}
          value={productId}
          error={fieldErrors.productId}
          onChange={(e) => {
            setProductId(e.target.value);
            setFieldErrors({});
          }}
        />

        <SelectField
          label="Phạm vi kho"
          options={warehouseOptions}
          value={warehouseId}
          onChange={(e) => {
            setWarehouseId(e.target.value);
            setFieldErrors((prev) => ({ ...prev, quantity: undefined }));
          }}
        />

        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          Tồn khả dụng còn hạn:{" "}
          <strong className="text-slate-900">
            {totalAvailable.toLocaleString("vi-VN")} {selectedProduct?.unit ?? ""}
          </strong>{" "}
          ({availableLots.length} lô đủ điều kiện FEFO)
        </div>

        <TextField
          label={`Số lượng ${mode === "issue" ? "xuất" : "giữ chỗ"} (${selectedProduct?.unit ?? "đv"})`}
          type="number"
          min="0.000001"
          step="any"
          required
          value={quantity}
          error={fieldErrors.quantity}
          onChange={(e) => {
            setQuantity(e.target.value);
            setFieldErrors((prev) => ({ ...prev, quantity: undefined }));
          }}
        />

        <TextField
          label="Ghi chú / Lý do"
          placeholder={mode === "issue" ? "Xuất dùng nội bộ, xuất bán..." : "Giữ chỗ cho đơn hàng..."}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="neutral" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={saving || totalAvailable <= 0}>
            {saving
              ? "Đang xử lý..."
              : mode === "issue"
                ? "Xác nhận xuất FEFO"
                : "Xác nhận giữ chỗ"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
