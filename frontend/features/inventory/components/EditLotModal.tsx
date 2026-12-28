"use client";

import { useState, type FormEvent } from "react";
import { notify } from "@/shared/toast";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField, type SelectOption } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import type { ActionResult, InventoryFormOptions, InventoryLot, UpdateLotInput } from "../types";

export interface EditLotModalProps {
  lot: InventoryLot;
  options: InventoryFormOptions;
  onSubmit: (id: number, input: UpdateLotInput) => Promise<ActionResult>;
  onClose: () => void;
}

type FieldErrors = Partial<
  Record<"warehouseId" | "quantity" | "mfgDate" | "expiryDate" | "unitCost", string>
>;

const EXPIRY_REQUIRED_TYPES = new Set(["substrate_material", "finished_good"]);

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function EditLotModal({ lot, options, onSubmit, onClose }: EditLotModalProps) {
  const canEditQuantity =
    !lot.packagingIssued && lot.reservedQuantity === 0 && lot.quantityOnHand === lot.initialQuantity;
  const expiryRequired = EXPIRY_REQUIRED_TYPES.has(lot.productType);

  const [warehouseId, setWarehouseId] = useState(String(lot.warehouseId));
  const [binId, setBinId] = useState(lot.binId ? String(lot.binId) : "");
  const [quantity, setQuantity] = useState(String(lot.initialQuantity));
  const [mfgDate, setMfgDate] = useState(lot.mfgDate ?? "");
  const [expiryDate, setExpiryDate] = useState(lot.expiryDate ?? "");
  const [supplierName, setSupplierName] = useState(lot.supplierName ?? "");
  const [note, setNote] = useState(lot.note ?? "");
  const [documentNo, setDocumentNo] = useState(lot.documentNo ?? "");
  const [unitCost, setUnitCost] = useState(lot.unitCost === null ? "" : String(lot.unitCost));
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const warehouseOptions: SelectOption[] = options.warehouses.map((w) => ({
    value: String(w.id),
    label: `${w.code} · ${w.name}`,
  }));

  const binOptions: SelectOption[] = [
    { value: "", label: "-- Chưa gán kệ --" },
    ...options.bins
      .filter((b) => warehouseId && String(b.warehouseId) === warehouseId)
      .map((b) => ({ value: String(b.id), label: b.code })),
  ];

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const today = todayIso();
    const nextErrors: FieldErrors = {};

    if (!warehouseId) nextErrors.warehouseId = "Vui lòng chọn kho";
    const qty = Number(quantity);
    if (canEditQuantity && (!quantity.trim() || !Number.isFinite(qty) || qty <= 0)) {
      nextErrors.quantity = "Số lượng phải lớn hơn 0";
    }
    if (mfgDate) {
      if (mfgDate > today) {
        nextErrors.mfgDate = "Ngày sản xuất không được lớn hơn ngày hôm nay";
      } else if (mfgDate > lot.receivedDate) {
        nextErrors.mfgDate = "Ngày sản xuất không được lớn hơn ngày nhập kho";
      }
    }
    if (expiryRequired && !expiryDate) {
      nextErrors.expiryDate = "Nguyên liệu và thành phẩm bắt buộc phải nhập HSD";
    } else if (expiryDate) {
      if (mfgDate && expiryDate <= mfgDate) {
        nextErrors.expiryDate = "Hạn sử dụng phải sau ngày sản xuất";
      } else if (expiryDate <= today) {
        nextErrors.expiryDate = "Hạn sử dụng phải sau ngày hôm nay";
      } else if (expiryDate <= lot.receivedDate) {
        nextErrors.expiryDate = "Hạn sử dụng phải sau ngày nhập kho";
      }
    }

    if (!lot.productionBatchId && unitCost.trim() && !(Number(unitCost) > 0)) {
      nextErrors.unitCost = "Đơn giá nhập phải lớn hơn 0";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      notify.error("Thông tin cập nhật chưa hợp lệ", Object.values(nextErrors)[0]);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    const result = await onSubmit(lot.id, {
      warehouseId: Number(warehouseId),
      binId: binId ? Number(binId) : null,
      quantity: canEditQuantity ? qty : undefined,
      mfgDate: mfgDate || null,
      expiryDate: expiryDate || null,
      supplierName: supplierName.trim() || null,
      note: note.trim() || null,
      documentNo: documentNo.trim() || null,
      unitCost: lot.productionBatchId ? undefined : unitCost.trim() ? Number(unitCost) : null,
    });
    setSaving(false);
    if (result.ok) onClose();
  }

  return (
    <Modal title={`Sửa lô ${lot.lotCode}`} onClose={onClose} className="max-w-xl">
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm">
          <div className="font-medium text-slate-900">{lot.productName}</div>
          <div className="mt-0.5 text-xs text-slate-500">
            SKU: <span className="font-mono">{lot.sku}</span> · Ngày nhập: {lot.receivedDate}
          </div>
        </div>

        <TextField
          label={`Số lượng (${lot.unit})`}
          type="number"
          min="0.000001"
          step="any"
          required
          disabled={!canEditQuantity}
          value={quantity}
          error={fieldErrors.quantity}
          hint={
            canEditQuantity
              ? "Lô chưa phát sinh xuất kho nên có thể sửa lại số lượng nhập."
              : "Lô đã xuất kho, đang giữ chỗ hoặc đã xuất bao bì nên không thể sửa số lượng."
          }
          onChange={(e) => {
            setQuantity(e.target.value);
            setFieldErrors((prev) => ({ ...prev, quantity: undefined }));
          }}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectField
            label="Kho lưu trữ"
            required
            options={warehouseOptions}
            value={warehouseId}
            error={fieldErrors.warehouseId}
            onChange={(e) => {
              setWarehouseId(e.target.value);
              setBinId("");
              setFieldErrors((prev) => ({ ...prev, warehouseId: undefined }));
            }}
          />
          <SelectField
            label="Vị trí kệ"
            options={binOptions}
            value={binId}
            disabled={!warehouseId}
            onChange={(e) => setBinId(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField
            label="Ngày sản xuất"
            type="date"
            max={todayIso()}
            value={mfgDate}
            error={fieldErrors.mfgDate}
            onChange={(e) => {
              setMfgDate(e.target.value);
              setFieldErrors((prev) => ({ ...prev, mfgDate: undefined, expiryDate: undefined }));
            }}
          />
          <TextField
            label="Hạn sử dụng (HSD)"
            type="date"
            required={expiryRequired}
            value={expiryDate}
            error={fieldErrors.expiryDate}
            onChange={(e) => {
              setExpiryDate(e.target.value);
              setFieldErrors((prev) => ({ ...prev, expiryDate: undefined }));
            }}
          />
        </div>

        {!lot.productionBatchId && (
          <>
            <TextField
              label="Nhà cung cấp"
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField
                label="Số chứng từ"
                maxLength={100}
                value={documentNo}
                onChange={(e) => setDocumentNo(e.target.value)}
              />
              <TextField
                label={`Đơn giá nhập (đ / ${lot.unit})`}
                type="number"
                min="0"
                step="0.01"
                value={unitCost}
                error={fieldErrors.unitCost}
                hint="Sửa đơn giá thì giá vốn bình quân được tính lại"
                onChange={(e) => {
                  setUnitCost(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, unitCost: undefined }));
                }}
              />
            </div>
          </>
        )}

        <TextField
          label="Ghi chú"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Đang lưu..." : "Lưu thay đổi"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
