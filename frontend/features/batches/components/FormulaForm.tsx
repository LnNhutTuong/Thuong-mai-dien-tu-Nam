"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { notify } from "@/shared/toast";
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

interface ItemError {
  productId?: string;
  quantity?: string;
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
  const [items, setItems] = useState<DraftItem[]>(
    editing?.items.map((item) => ({
      productId: String(item.productId),
      quantity: String(item.quantity),
    })) ?? [{ productId: "", quantity: "" }],
  );
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | undefined>();
  const [baseBagError, setBaseBagError] = useState<string | undefined>();
  const [itemErrors, setItemErrors] = useState<ItemError[]>([]);

  function updateItem(index: number, patch: Partial<DraftItem>) {
    setItems((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));
    setItemErrors((current) =>
      current.map((err, i) =>
        i === index
          ? {
              productId: patch.productId !== undefined ? undefined : err.productId,
              quantity: patch.quantity !== undefined ? undefined : err.quantity,
            }
          : err,
      ),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let firstError: string | undefined;
    let nextNameError: string | undefined;
    let nextBaseError: string | undefined;

    if (!name.trim()) {
      nextNameError = "Vui lòng nhập tên công thức";
      firstError = firstError ?? nextNameError;
    }

    const base = Number(baseBagCount);
    if (!baseBagCount.trim() || !Number.isInteger(base) || base < 1) {
      nextBaseError = "Số bịch cơ sở phải là số nguyên lớn hơn 0";
      firstError = firstError ?? nextBaseError;
    }

    const seen = new Set<number>();
    const nextItemErrors: ItemError[] = items.map((item) => {
      const err: ItemError = {};
      const pid = Number(item.productId);
      const qty = Number(item.quantity);
      if (!item.productId || pid < 1) {
        err.productId = "Vui lòng chọn hàng hóa";
        firstError = firstError ?? err.productId;
      } else if (seen.has(pid)) {
        err.productId = "Hàng hóa này đã có trong công thức";
        firstError = firstError ?? err.productId;
      } else {
        seen.add(pid);
      }
      if (!item.quantity.trim() || !Number.isFinite(qty) || qty <= 0) {
        err.quantity = "Định lượng phải > 0";
        firstError = firstError ?? err.quantity;
      }
      return err;
    });

    if (items.length === 0) {
      firstError = firstError ?? "Công thức phải có ít nhất 1 nguyên liệu";
    }

    setNameError(nextNameError);
    setBaseBagError(nextBaseError);
    setItemErrors(nextItemErrors);

    if (firstError) {
      notify.error("Thông tin công thức chưa hợp lệ", firstError);
      return;
    }

    const parsedItems = items.map((item) => ({
      productId: Number(item.productId),
      quantity: Number(item.quantity),
    }));

    setSaving(true);
    const result = await onSubmit({ name: name.trim(), baseBagCount: base, items: parsedItems });
    setSaving(false);
    if (result.ok) onClose();
  }

  return (
    <Modal
      title={editing ? "Sửa công thức phôi" : "Tạo công thức phôi"}
      description="Định lượng nguyên liệu trộn, túi PP và nút bông cho số bịch cơ sở."
      onClose={onClose}
      className="max-w-xl"
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <TextField
          label="Tên công thức"
          required
          value={name}
          error={nameError}
          onChange={(event) => {
            setName(event.target.value);
            setNameError(undefined);
          }}
        />
        <TextField
          label="Số bịch cơ sở"
          type="number"
          min={1}
          step={1}
          required
          value={baseBagCount}
          error={baseBagError}
          onChange={(event) => {
            setBaseBagCount(event.target.value);
            setBaseBagError(undefined);
          }}
          hint="Ví dụ: 1.000 hoặc 2.000 bịch."
        />
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-700">Nguyên liệu và vật tư phôi</span>
            <Button
              type="button"
              variant="tonal"
              size="sm"
              onClick={() => setItems((current) => [...current, { productId: "", quantity: "" }])}
            >
              <Plus className="h-3.5 w-3.5" /> Thêm dòng
            </Button>
          </div>
          {products.length === 0 ? (
            <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
              Chưa có nguyên liệu trộn hoặc vật tư phôi đang dùng. Hãy phân loại hàng hóa trước.
            </p>
          ) : (
            items.map((item, index) => {
              const selectedIds = new Set(items.filter((_, i) => i !== index).map((row) => row.productId));
              const selectedProduct = products.find((product) => String(product.id) === item.productId);
              const rowErr = itemErrors[index];
              return (
                <div key={index} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 sm:grid-cols-[minmax(0,1fr)_7.5rem_2rem]">
                  <label className="col-span-full block text-xs font-medium text-slate-600 sm:col-span-1">
                    Hàng hóa
                    <select
                      value={item.productId}
                      onChange={(event) => updateItem(index, { productId: event.target.value })}
                      className={`mt-1 h-9 w-full rounded-lg border bg-white px-2 text-sm text-slate-900 focus:outline-none ${
                        rowErr?.productId ? "border-red-500" : "border-slate-200 focus:border-brand"
                      }`}
                    >
                      <option value="">Chọn hàng hóa</option>
                      {products.map((product) => (
                        <option
                          key={product.id}
                          value={product.id}
                          disabled={selectedIds.has(String(product.id))}
                        >
                          {product.sku} · {product.name} ({PRODUCT_TYPE_LABELS[product.productType]})
                        </option>
                      ))}
                    </select>
                    {rowErr?.productId && (
                      <span className="mt-1 block text-xs font-normal text-red-600">{rowErr.productId}</span>
                    )}
                  </label>
                  <label className="block text-xs font-medium text-slate-600">
                    Định lượng ({selectedProduct?.unit ?? "đv"})
                    <input
                      type="number"
                      min="0.000001"
                      step="any"
                      value={item.quantity}
                      onChange={(event) => updateItem(index, { quantity: event.target.value })}
                      className={`mt-1 h-9 w-full rounded-lg border px-2 text-sm focus:outline-none ${
                        rowErr?.quantity ? "border-red-500" : "border-slate-200 focus:border-brand"
                      }`}
                    />
                    {rowErr?.quantity && (
                      <span className="mt-1 block text-xs font-normal text-red-600">{rowErr.quantity}</span>
                    )}
                  </label>
                  <Button
                    type="button"
                    variant="dangerSoft"
                    size="icon"
                    aria-label="Xóa dòng"
                    className="mt-5"
                    onClick={() => setItems((current) => current.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              );
            })
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Button type="button" variant="neutral" onClick={onClose} disabled={saving}>
            Hủy
          </Button>
          <Button type="submit" disabled={saving || products.length === 0}>
            {saving ? "Đang lưu..." : editing ? "Lưu thay đổi" : "Tạo công thức"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
