"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField, type SelectOption } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import { PRODUCT_TYPE_LABELS, PRODUCT_TYPES, type ActionResult, type Category, type Product, type ProductInput, type ProductType } from "../types";
import { generateProductSku } from "../utils";

export interface ProductFormProps {
  editing: Product | null;
  categories: readonly Category[];
  existingSkus: readonly string[];
  onSubmit: (input: ProductInput) => Promise<ActionResult>;
  onClose: () => void;
}

export function ProductForm({ editing, categories, existingSkus, onSubmit, onClose }: ProductFormProps) {
  const options: SelectOption[] = categories.map((c) => ({ value: String(c.id), label: c.name }));
  const productTypeOptions: SelectOption[] = PRODUCT_TYPES.map((type) => ({ value: type, label: PRODUCT_TYPE_LABELS[type] }));
  const [gtin, setGtin] = useState(editing?.gtin ?? "");
  const [name, setName] = useState(editing?.name ?? "");
  const [categoryId, setCategoryId] = useState<string>(editing ? String(editing.categoryId) : (options[0]?.value ?? ""));
  const [unit, setUnit] = useState(editing?.unit ?? "");
  const [spec, setSpec] = useState(editing?.spec ?? "");
  const [productType, setProductType] = useState<ProductType>(editing?.productType ?? "other");
  const [isActive, setIsActive] = useState(editing?.isActive ?? true);
  const [minStock, setMinStock] = useState(editing?.minStock != null ? String(editing.minStock) : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedCategory = categories.find((c) => String(c.id) === categoryId);
  const skuValue = editing
    ? editing.sku
    : generateProductSku({
        categoryCodeOrName: selectedCategory?.code || selectedCategory?.name || "",
        name,
        spec,
        existingSkus,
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
      unit: unit.trim(), spec: spec.trim(), productType, isActive,
      minStock: minStock.trim() === "" ? null : Number(minStock),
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
        <SelectField label="Loại hàng hóa" options={productTypeOptions} value={productType}
          onChange={(e) => setProductType(e.target.value as ProductType)} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Đơn vị tính" required placeholder="kg, hộp, thùng..." value={unit} onChange={(e) => setUnit(e.target.value)} />
          <TextField label="Khối lượng / Đóng gói" placeholder="100g, 20 hộp/thùng..." value={spec} onChange={(e) => setSpec(e.target.value)} />
        </div>
        <TextField
          label="Mã SKU"
          required
          readOnly
          value={skuValue}
          placeholder="Tự sinh khi chọn danh mục"
          hint={editing ? "Mã SKU cố định, không thể chỉnh sửa." : "Tự sinh theo danh mục và quy cách; tự thêm tên/mã nối tiếp nếu trùng."}
          className="cursor-not-allowed bg-slate-50 text-slate-600"
        />
        <TextField label="GTIN (13 hoặc 14 số, có thể bỏ trống)" inputMode="numeric" value={gtin} onChange={(e) => setGtin(e.target.value)} />
        <TextField
          label={`Tồn tối thiểu${unit.trim() ? ` (${unit.trim()})` : ""}`}
          type="number"
          min="0"
          step="any"
          value={minStock}
          onChange={(e) => setMinStock(e.target.value)}
          hint="Tồn khả dụng xuống dưới mức này thì cảnh báo. Để trống nếu không theo dõi."
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          Đang sử dụng
        </label>
        {error && <Alert message={error} />}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="neutral" onClick={onClose}>Hủy</Button>
          <Button type="submit" disabled={saving}>{saving ? "Đang lưu..." : "Lưu"}</Button>
        </div>
      </form>
    </Modal>
  );
}
