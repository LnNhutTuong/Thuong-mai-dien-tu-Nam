"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField, type SelectOption } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import { WAREHOUSE_KINDS, WAREHOUSE_KIND_LABELS, type ActionResult, type Warehouse, type WarehouseInput, type WarehouseKind } from "../types";

const KIND_OPTIONS: readonly SelectOption[] = WAREHOUSE_KINDS.map((k) => ({ value: k, label: WAREHOUSE_KIND_LABELS[k] }));

export interface WarehouseFormProps {
  /** Có giá trị = đang sửa; null = thêm mới */
  editing: Warehouse | null;
  onSubmit: (input: WarehouseInput) => Promise<ActionResult>;
  onClose: () => void;
}

export function WarehouseForm({ editing, onSubmit, onClose }: WarehouseFormProps) {
  const [code, setCode] = useState(editing?.code ?? "");
  const [name, setName] = useState(editing?.name ?? "");
  const [kind, setKind] = useState<WarehouseKind>(editing?.kind ?? "raw_material");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [isActive, setIsActive] = useState(editing?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const result = await onSubmit({ code: code.trim(), name: name.trim(), kind, description: description.trim(), isActive });
    setSaving(false);
    if (result.ok) onClose();
    else setError(result.error);
  }

  return (
    <Modal title={editing ? "Sửa kho" : "Thêm kho"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <TextField label="Mã kho" required value={code} onChange={(e) => setCode(e.target.value)} />
        <TextField label="Tên kho" required value={name} onChange={(e) => setName(e.target.value)} />
        <SelectField label="Loại kho" options={KIND_OPTIONS} value={kind} onChange={(e) => setKind(e.target.value as WarehouseKind)} />
        <TextField label="Mô tả" value={description} onChange={(e) => setDescription(e.target.value)} />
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
