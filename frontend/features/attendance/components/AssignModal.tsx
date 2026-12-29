"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import { useActiveEmployees } from "../hooks/useActiveEmployees";
import { SHIFT_CODES, SHIFT_LABELS, type ActionResult, type AssignInput, type ShiftCode } from "../types";

export interface AssignModalProps {
  day: string;
  shift: ShiftCode;
  onSubmit: (input: AssignInput) => Promise<ActionResult>;
  onClose: () => void;
}

export function AssignModal({ day, shift, onSubmit, onClose }: AssignModalProps) {
  const { employees, error: loadError } = useActiveEmployees();
  const [form, setForm] = useState<AssignInput>({ employeeId: 0, shiftCode: shift, dateFrom: day, dateTo: day });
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
    <Modal title="Xếp ca" description="Chọn nhiều ngày để xếp một lần, tối đa 31 ngày." onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        {(error || loadError) && <Alert message={error ?? loadError ?? ""} />}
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
        <SelectField
          label="Ca"
          value={form.shiftCode}
          onChange={(e) => setForm({ ...form, shiftCode: e.target.value as ShiftCode })}
          options={SHIFT_CODES.map((code) => ({ value: code, label: SHIFT_LABELS[code] }))}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Từ ngày"
            type="date"
            required
            value={form.dateFrom}
            onChange={(e) =>
              setForm({
                ...form,
                dateFrom: e.target.value,
                dateTo: form.dateTo < e.target.value ? e.target.value : form.dateTo,
              })
            }
          />
          <TextField
            label="Đến ngày"
            type="date"
            required
            min={form.dateFrom}
            value={form.dateTo}
            onChange={(e) => setForm({ ...form, dateTo: e.target.value })}
          />
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="neutral" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={saving || !form.employeeId}>
            {saving ? "Đang lưu..." : "Xếp ca"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
