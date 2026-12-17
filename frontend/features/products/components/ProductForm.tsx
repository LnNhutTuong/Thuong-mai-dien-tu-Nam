"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField, type SelectOption } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import type { ActionResult, Category, Product, ProductInput } from "../types";
import { generateProductSku } from "../utils";

export interface ProductFormProps {
  editing: Product | null;
  categories: readonly Category[];
  onSubmit: (input: ProductInput) => Promise<ActionResult>;
  onClose: () => void;
}

export function ProductForm({ editing, categories, onSubmit, onClose }: ProductFormProps) {
  const options: SelectOption[] = categories.map((c) => ({ value: String(c.id), label: c.name }));
  const [createdDate] = useState(() => new Date());
  const [gtin, setGtin] = useState(editing?.gtin ?? "");
  const [name, setName] = useState(editing?.name ?? "");
  const [categoryId, setCategoryId] = useState<string>(editing ? String(editing.categoryId) : (options[0]?.value ?? ""));
  const [unit, setUnit] = useState(editing?.unit ?? "");
  const [spec, setSpec] = useState(editing?.spec ?? "");
  const [isActive, setIsActive] = useState(editing?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedCategory = categories.find((c) => String(c.id) === categoryId);
  const skuValue = editing
    ? editing.sku
    : generateProductSku({
        categoryCodeOrName: selectedCategory?.code || selectedCategory?.name || "",
        name,
        spec,
        date: createdDate,
      });

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!categoryId) {
      setError("Hãy tạo danh mục trước khi thêm hàng hóa");
      return;
    }
    setSaving(true);
    setError(null);
    const result = await onSubmit({
      sku: skuValue.trim(), gtin: gtin.trim(), name: name.trim(), categoryId: Number(categoryId),
      unit: unit.trim(), spec: spec.trim(), isActive,
    });
    setSaving(false);
    if (result.ok) onClose();
    else setError(result.error);
  }

  return (
    <Modal title={editing ? "Sửa hàng hóa" : "Thêm hàng hóa"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <TextField label="Tên hàng hóa" required value={name} onChange={(e) => setName(e.target.value)} />
        <SelectField label="Danh mục" options={options} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Đơn vị tính" required placeholder="kg, hộp, thùng..." value={unit} onChange={(e) => setUnit(e.target.value)} />
          <TextField label="Quy cách" placeholder="100g, 20 hộp/thùng..." value={spec} onChange={(e) => setSpec(e.target.value)} />
        </div>
        <TextField
          label="Mã SKU"
          required
          readOnly
          value={skuValue}
          placeholder="Tự sinh khi nhập tên hàng hóa"
          hint={editing ? "Mã SKU cố định, không thể chỉnh sửa." : "Tự sinh theo danh mục, tên, quy cách và ngày tạo (không thể sửa)."}
          className="cursor-not-allowed bg-slate-50 text-slate-600"
        />
        <TextField label="GTIN (13 hoặc 14 số, có thể bỏ trống)" inputMode="numeric" value={gtin} onChange={(e) => setGtin(e.target.value)} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          Đang sử dụng
        </label>
        {error && <Alert message={error} />}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>Hủy</Button>
          <Button type="submit" disabled={saving}>{saving ? "Đang lưu..." : "Lưu"}</Button>
        </div>
      </form>
    </Modal>
  );
}
