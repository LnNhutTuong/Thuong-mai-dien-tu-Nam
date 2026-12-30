"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import { useActiveEmployees } from "../hooks/useActiveEmployees";
import { toInput } from "../time";
import type { ActionResult, AttendanceRecord, RecordInput } from "../types";

export interface RecordModalProps {
  /** null = nhập công mới */
  record: AttendanceRecord | null;
  onSubmit: (input: RecordInput) => Promise<ActionResult>;
  onClose: () => void;
}

export function RecordModal({ record, onSubmit, onClose }: RecordModalProps) {
  const { employees, error: loadError } = useActiveEmployees();
  const [form, setForm] = useState<RecordInput>({
    employeeId: record?.employeeId ?? 0,
    checkInAt: record ? toInput(record.checkInAt) : "",
    checkOutAt: record?.checkOutAt ? toInput(record.checkOutAt) : "",
    note: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const result = await onSubmit(form);
    setSaving(false);
    if (result.ok) onClose();
    else setError(result.error);
  }

  return (
    <Modal
      title={record ? `Sửa công của ${record.employeeName}` : "Nhập công thủ công"}
      description="Giờ Việt Nam. Lý do được ghi vào nhật ký."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {(error || loadError) && <Alert message={error ?? loadError ?? ""} />}
        {!record && (
          <SelectField
            label="Nhân viên"
            required
            value={form.employeeId || ""}
            onChange={(e) => setForm({ ...form, employeeId: Number(e.target.value) })}
            options={[
              { value: "", label: employees ? "— Chọn nhân viên —" : "Đang tải..." },
              ...(employees ?? []).map((e) => ({ value: String(e.id), label: `${e.code} · ${e.fullName}` })),
            ]}
          />
        )}
        <TextField
          label="Giờ vào"
          type="datetime-local"
          required
          value={form.checkInAt}
          onChange={(e) => setForm({ ...form, checkInAt: e.target.value })}
        />
        <TextField
          label="Giờ ra"
          type="datetime-local"
          hint="Để trống nếu chưa ra"
          value={form.checkOutAt}
          onChange={(e) => setForm({ ...form, checkOutAt: e.target.value })}
        />
        <TextField
          label="Lý do"
          required
          maxLength={500}
          placeholder="Quên chấm ra, điện thoại hết pin..."
          value={form.note}
          onChange={(e) => setForm({ ...form, note: e.target.value })}
        />
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="neutral" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={saving || !form.employeeId || !form.checkInAt || !form.note.trim()}>
            {saving ? "Đang lưu..." : "Lưu"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
