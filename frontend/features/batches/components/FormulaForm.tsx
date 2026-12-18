"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { TextField } from "@/shared/ui/TextField";
import type { ActionResult, FormulaProduct, SubstrateFormula, SubstrateFormulaInput } from "../types";

const PRODUCT_TYPE_LABELS = {
  substrate_material: "Nguyên liệu trộn",
  spawn_supply: "Vật tư phôi",
} as const;

interface DraftItem {
  productId: string;
  quantity: string;
}

interface FormulaFormProps {
  editing: SubstrateFormula | null;
  products: readonly FormulaProduct[];
  onSubmit: (input: SubstrateFormulaInput) => Promise<ActionResult>;
  onClose: () => void;
}

export function FormulaForm({ editing, products, onSubmit, onClose }: FormulaFormProps) {
  const [name, setName] = useState(editing?.name ?? "");
  const [baseBagCount, setBaseBagCount] = useState(String(editing?.baseBagCount ?? 1000));
  const [items, setItems] = useState<DraftItem[]>(editing?.items.map((item) => ({
    productId: String(item.productId), quantity: String(item.quantity),
  })) ?? [{ productId: "", quantity: "" }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateItem(index: number, patch: Partial<DraftItem>) {
    setItems((current) => current.map((item, i) => i === index ? { ...item, ...patch } : item));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const base = Number(baseBagCount);
    const parsedItems = items.map((item) => ({ productId: Number(item.productId), quantity: Number(item.quantity) }));
    if (!Number.isInteger(base) || base < 1) {
      setError("Số bịch cơ sở phải là số nguyên lớn hơn 0.");
      return;
    }
    if (parsedItems.length === 0 || parsedItems.some((item) => item.productId < 1 || !Number.isFinite(item.quantity) || item.quantity <= 0)) {
      setError("Mỗi dòng cần chọn hàng hóa và nhập định lượng lớn hơn 0.");
      return;
    }
    if (new Set(parsedItems.map((item) => item.productId)).size !== parsedItems.length) {
      setError("Mỗi hàng hóa chỉ được thêm một lần; hãy gộp định lượng vào cùng một dòng.");
      return;
    }
    setSaving(true);
    const result = await onSubmit({ name: name.trim(), baseBagCount: base, items: parsedItems });
    setSaving(false);
    if (result.ok) onClose();
    else setError(result.error);
  }

  return (
    <Modal title={editing ? "Sửa công thức phôi" : "Tạo công thức phôi"}
      description="Định lượng nguyên liệu trộn, túi PP và nút bông cho số bịch cơ sở." onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert message={error} />}
        <TextField label="Tên công thức" required value={name} onChange={(event) => setName(event.target.value)} />
        <TextField label="Số bịch cơ sở" type="number" min={1} step={1} required value={baseBagCount}
          onChange={(event) => setBaseBagCount(event.target.value)} hint="Ví dụ: 1.000 hoặc 2.000 bịch." />
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-700">Nguyên liệu và vật tư phôi</span>
            <Button type="button" variant="secondary" size="sm" onClick={() => setItems((current) => [...current, { productId: "", quantity: "" }])}>
              <Plus className="h-3.5 w-3.5" /> Thêm dòng
            </Button>
          </div>
          {products.length === 0 ? (
            <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Chưa có nguyên liệu trộn hoặc vật tư phôi đang dùng. Hãy phân loại hàng hóa trước.</p>
          ) : items.map((item, index) => {
            const selectedIds = new Set(items.filter((_, i) => i !== index).map((row) => row.productId));
            const selectedProduct = products.find((product) => String(product.id) === item.productId);
            return (
              <div key={index} className="grid grid-cols-[minmax(0,1fr)_6rem_2rem] items-end gap-2">
                <label className="block text-xs font-medium text-slate-600">Hàng hóa
                  <select required value={item.productId} onChange={(event) => updateItem(index, { productId: event.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-900">
                    <option value="">Chọn hàng hóa</option>
                    {products.map((product) => <option key={product.id} value={product.id} disabled={selectedIds.has(String(product.id))}>
                      {product.sku} · {product.name} ({PRODUCT_TYPE_LABELS[product.productType]})
                    </option>)}
                  </select>
                </label>
                <label className="block text-xs font-medium text-slate-600">Định lượng ({selectedProduct?.unit ?? "đv"})
                  <input required type="number" min="0.000001" step="any" value={item.quantity}
                    onChange={(event) => updateItem(index, { quantity: event.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2 text-sm" />
                </label>
                <Button type="button" variant="ghost" size="icon" aria-label="Xóa dòng"
                  onClick={() => setItems((current) => current.filter((_, i) => i !== index))}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            );
          })}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Hủy</Button>
          <Button type="submit" disabled={saving || products.length === 0}>{saving ? "Đang lưu..." : editing ? "Lưu thay đổi" : "Tạo công thức"}</Button>
        </div>
      </form>
    </Modal>
  );
}
