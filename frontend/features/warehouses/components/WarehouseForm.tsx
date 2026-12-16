"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField, type SelectOption } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import { nextWarehouseCode } from "../codeGenerator";
import { WAREHOUSE_KINDS, WAREHOUSE_KIND_LABELS, type ActionResult, type Warehouse, type WarehouseInput, type WarehouseKind } from "../types";

const KIND_OPTIONS: readonly SelectOption[] = WAREHOUSE_KINDS.map((k) => ({ value: k, label: WAREHOUSE_KIND_LABELS[k] }));

export interface WarehouseFormProps {
  /** Có giá trị = đang sửa; null = thêm mới */
  editing: Warehouse | null;
  existingWarehouses?: readonly Warehouse[];
  onSubmit: (input: WarehouseInput) => Promise<ActionResult>;
  onClose: () => void;
}

export function WarehouseForm({ editing, existingWarehouses = [], onSubmit, onClose }: WarehouseFormProps) {
  const initialKind: WarehouseKind = editing?.kind ?? "raw_material";
  const initialAutoCode = editing ? "" : nextWarehouseCode(initialKind, existingWarehouses);

  const [code, setCode] = useState(editing?.code ?? initialAutoCode);
  const [lastAutoCode, setLastAutoCode] = useState(initialAutoCode);
  const [name, setName] = useState(editing?.name ?? "");
  const [kind, setKind] = useState<WarehouseKind>(initialKind);
  const [description, setDescription] = useState(editing?.description ?? "");
  const [isActive, setIsActive] = useState(editing?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleKindChange(nextKind: WarehouseKind) {
    setKind(nextKind);
    if (!editing) {
      const nextCode = nextWarehouseCode(nextKind, existingWarehouses);
      if (code.trim() === "" || code === lastAutoCode) {
        setCode(nextCode);
      }
      setLastAutoCode(nextCode);
    }
  }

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
    <Modal
      title={editing ? "Sửa thông tin kho" : "Thêm kho mới"}
      description={editing ? `Cập nhật thông tin cho kho ${editing.code}.` : "Mã kho được gợi ý tự động theo loại kho."}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <SelectField
          label="Loại kho"
          options={KIND_OPTIONS}
          value={kind}
          onChange={(e) => handleKindChange(e.target.value as WarehouseKind)}
        />
        <TextField
          label="Mã kho"
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          hint={!editing ? "Tự sinh theo loại kho, bạn có thể chỉnh sửa nếu cần." : undefined}
        />
        <TextField
          label="Tên kho"
          required
          placeholder="Ví dụ: Kho nguyên liệu chính"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          label="Mô tả"
          placeholder="Ghi chú thêm về vị trí hoặc chức năng kho"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
          />
          Đang sử dụng
        </label>
        {error && <Alert message={error} />}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Đang lưu..." : "Lưu"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
