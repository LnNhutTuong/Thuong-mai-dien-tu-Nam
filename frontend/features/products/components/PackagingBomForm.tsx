"use client";

import { Plus, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import type { ActionResult, PackagingBom, PackagingBomInput, Product } from "../types";

export interface PackagingBomFormProps {
  bom: PackagingBom | null;
  boms: PackagingBom[];
  products: Product[];
  onSubmit: (input: PackagingBomInput) => Promise<ActionResult>;
  onClose: () => void;
}

interface Line {
  key: number;
  productId: string;
  quantity: string;
}

export function PackagingBomForm({ bom, boms, products, onSubmit, onClose }: PackagingBomFormProps) {
  const [productId, setProductId] = useState(bom ? String(bom.productId) : "");
  const [baseQuantity, setBaseQuantity] = useState(bom ? String(bom.baseQuantity) : "1");
  const [lines, setLines] = useState<Line[]>(
    bom
      ? bom.items.map((i, index) => ({ key: index, productId: String(i.productId), quantity: String(i.quantity) }))
      : [{ key: 0, productId: "", quantity: "" }],
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const used = new Set(boms.filter((b) => b.id !== bom?.id).map((b) => b.productId));
  const finished = products.filter((p) => p.productType === "finished_good" && p.isActive && !used.has(p.id));
  const packaging = products.filter((p) => p.productType === "finished_packaging" && p.isActive);
  const unit = products.find((p) => String(p.id) === productId)?.unit ?? "đơn vị";

  function setLine(key: number, patch: Partial<Line>) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const base = Number(baseQuantity);
    const chosen = lines.map((l) => l.productId);
    let message: string | null = null;
    if (!productId) message = "Vui lòng chọn thành phẩm";
    else if (!Number.isInteger(base) || base <= 0) message = "Định mức cho bao nhiêu thành phẩm phải là số nguyên lớn hơn 0";
    else if (lines.some((l) => !l.productId || !(Number(l.quantity) > 0))) message = "Mỗi dòng cần chọn bao bì và số lượng lớn hơn 0";
    else if (new Set(chosen).size !== chosen.length) message = "Mỗi loại bao bì chỉ chọn một lần";
    setError(message);
    if (message) return;

    setSaving(true);
    const result = await onSubmit({
      productId: Number(productId),
      baseQuantity: base,
      items: lines.map((l) => ({ productId: Number(l.productId), quantity: Number(l.quantity) })),
    });
    setSaving(false);
    if (result.ok) onClose();
    else setError(result.error);
  }

  return (
    <Modal title={bom ? `Sửa BOM đóng gói ${bom.sku}` : "Thêm BOM đóng gói"} onClose={onClose} className="max-w-xl">
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert message={error} />}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr]">
          <SelectField
            label="Thành phẩm"
            required
            options={[
              { value: "", label: "-- Chọn thành phẩm --" },
              ...finished.map((p) => ({ value: String(p.id), label: `${p.sku} · ${p.name}` })),
            ]}
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
          />
          <TextField
            label={`Định mức cho (${unit})`}
            type="number"
            min="1"
            step="1"
            required
            value={baseQuantity}
            onChange={(e) => setBaseQuantity(e.target.value)}
          />
        </div>
        <p className="text-xs text-slate-500">
          Ví dụ thùng 20 hộp: định mức cho 20, gồm 20 vỏ hộp, 20 tem và 1 thùng.
        </p>

        <div className="space-y-2">
          {lines.map((line, index) => (
            <div key={line.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[2fr_1fr_auto] max-sm:[&>label:first-child]:col-span-full">
              <SelectField
                label={`Bao bì ${index + 1}`}
                options={[
                  { value: "", label: "-- Chọn bao bì --" },
                  ...packaging.map((p) => ({ value: String(p.id), label: `${p.sku} · ${p.name} (${p.unit})` })),
                ]}
                value={line.productId}
                onChange={(e) => setLine(line.key, { productId: e.target.value })}
              />
              <TextField
                label={`Số lượng ${index + 1}`}
                type="number"
                min="0"
                step="any"
                value={line.quantity}
                onChange={(e) => setLine(line.key, { quantity: e.target.value })}
              />
              <button
                type="button"
                aria-label={`Bỏ dòng ${index + 1}`}
                disabled={lines.length === 1}
                onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                className="mb-1 rounded-md border border-red-400 bg-red-50 p-2 text-red-700 hover:bg-red-100 disabled:opacity-30"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
          {packaging.length === 0 && (
            <p className="text-xs text-amber-700">Chưa có hàng loại “Bao bì thành phẩm”. Hãy thêm ở tab Hàng hóa.</p>
          )}
          <Button
            type="button"
            size="sm"
            variant="tonal"
            onClick={() =>
              setLines((prev) => [...prev, { key: Math.max(...prev.map((l) => l.key)) + 1, productId: "", quantity: "" }])
            }
          >
            <Plus className="h-4 w-4" />
            Thêm dòng
          </Button>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="neutral" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Đang lưu..." : "Lưu BOM"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
