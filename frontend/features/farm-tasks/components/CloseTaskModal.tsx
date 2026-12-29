"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { TextField } from "@/shared/ui/TextField";
import { ALERT_LABELS, type ActionResult, type FarmTask } from "../types";

export type CloseMode = "complete" | "cancel";

export interface CloseTaskModalProps {
  task: FarmTask;
  mode: CloseMode;
  onSubmit: (note: string) => Promise<ActionResult>;
  onClose: () => void;
}

const COPY = {
  complete: { title: "Hoàn thành phiếu", field: "Đã xử lý thế nào", placeholder: "Đã mở quạt hút, CO₂ về 850 ppm", button: "Hoàn thành" },
  cancel: { title: "Hủy phiếu", field: "Lý do hủy", placeholder: "Cảm biến báo sai", button: "Hủy phiếu" },
} as const;

export function CloseTaskModal({ task, mode, onSubmit, onClose }: CloseTaskModalProps) {
  const copy = COPY[mode];
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const missing = touched && !note.trim();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (!note.trim()) return;
    setSaving(true);
    setError(null);
    const result = await onSubmit(note.trim());
    setSaving(false);
    if (result.ok) onClose();
    else setError(result.error);
  }

  return (
    <Modal title={`${copy.title} ${task.code}`} description={`${ALERT_LABELS[task.alertType]} ${task.location}`} onClose={onClose}>
      <form noValidate onSubmit={handleSubmit} className="space-y-3">
        {error && <Alert message={error} />}
        <TextField
          label={copy.field}
          required
          autoFocus
          maxLength={500}
          placeholder={copy.placeholder}
          value={note}
          error={missing ? "Hãy ghi ngắn gọn để người sau biết" : undefined}
          onChange={(e) => setNote(e.target.value)}
        />
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="neutral" onClick={onClose}>
            Đóng
          </Button>
          <Button type="submit" variant={mode === "cancel" ? "danger" : "primary"} disabled={saving}>
            {saving ? "Đang lưu..." : copy.button}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
