"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { TextField } from "@/shared/ui/TextField";
import type { ActionResult, Bin, BinInput } from "../types";

export interface BinFormProps {
  editing: Bin | null;
  onSubmit: (input: BinInput) => Promise<ActionResult>;
  onClose: () => void;
}

export function BinForm({ editing, onSubmit, onClose }: BinFormProps) {
  const [code, setCode] = useState(editing?.code ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [isActive, setIsActive] = useState(editing?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const result = await onSubmit({ code: code.trim(), description: description.trim(), isActive });
    setSaving(false);
    if (result.ok) onClose();
    else setError(result.error);
  }

  return (
    <Modal title={editing ? "Sửa vị trí kệ" : "Thêm vị trí kệ"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <TextField label="Mã kệ / ngăn" required value={code} onChange={(e) => setCode(e.target.value)} />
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
