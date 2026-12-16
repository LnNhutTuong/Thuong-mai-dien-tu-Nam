"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { TextField } from "@/shared/ui/TextField";
import type { ActionResult, Bin, BinInput } from "../types";

export interface BinFormProps {
  editing: Bin | null;
  suggestedCode?: string;
  onSubmit: (input: BinInput) => Promise<ActionResult>;
  onClose: () => void;
}

export function BinForm({ editing, suggestedCode = "", onSubmit, onClose }: BinFormProps) {
  const [code, setCode] = useState(editing?.code ?? suggestedCode);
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
    <Modal
      title={editing ? "Sửa vị trí kệ" : "Thêm vị trí kệ"}
      description={editing ? `Cập nhật thông tin cho kệ ${editing.code}.` : "Mã kệ được gợi ý tăng dần theo kho."}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <TextField
          label="Mã kệ / ngăn"
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          hint={!editing ? "Tự sinh tăng dần, bạn có thể chỉnh sửa nếu cần." : undefined}
        />
        <TextField
          label="Mô tả"
          placeholder="Ví dụ: Kệ tầng 1 - khu A"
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
