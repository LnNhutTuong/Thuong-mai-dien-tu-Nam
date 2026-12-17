"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { TextField } from "@/shared/ui/TextField";
import type { ActionResult, Category, CategoryInput } from "../types";
import { toUpperSnakeCode } from "../utils";

export interface CategoryFormProps {
  editing: Category | null;
  onSubmit: (input: CategoryInput) => Promise<ActionResult>;
  onClose: () => void;
}

export function CategoryForm({ editing, onSubmit, onClose }: CategoryFormProps) {
  const [code, setCode] = useState(editing?.code ?? "");
  const [name, setName] = useState(editing?.name ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [isActive, setIsActive] = useState(editing?.isActive ?? true);
  const [isCodeManuallyEdited, setIsCodeManuallyEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleNameChange(nextName: string) {
    setName(nextName);
    if (!editing && !isCodeManuallyEdited) {
      setCode(toUpperSnakeCode(nextName));
    }
  }

  function handleCodeChange(nextCode: string) {
    setCode(nextCode);
    if (!editing) {
      setIsCodeManuallyEdited(nextCode.trim().length > 0);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const result = await onSubmit({ code: code.trim(), name: name.trim(), description: description.trim(), isActive });
    setSaving(false);
    if (result.ok) onClose();
    else setError(result.error);
  }

  return (
    <Modal title={editing ? "Sửa danh mục" : "Thêm danh mục"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <TextField
          label="Tên danh mục"
          required
          value={name}
          onChange={(e) => handleNameChange(e.target.value)}
        />
        <TextField
          label="Mã danh mục"
          required
          value={code}
          placeholder="VD: NGUYEN_LIEU"
          hint={!editing ? "Tự sinh theo tên danh mục, bạn có thể chỉnh sửa lại." : undefined}
          onChange={(e) => handleCodeChange(e.target.value)}
        />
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
