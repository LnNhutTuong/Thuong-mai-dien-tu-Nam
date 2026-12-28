"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import { useAccountOptions } from "../hooks/useAccountOptions";
import type { ActionResult } from "../hooks/useEmployees";
import { POSITION_LABELS, type Employee, type EmployeeInput, type Position } from "../types";

export interface EmployeeFormModalProps {
  employee: Employee | null;
  onSubmit: (input: EmployeeInput) => Promise<ActionResult>;
  onClose: () => void;
}

export function EmployeeFormModal({ employee, onSubmit, onClose }: EmployeeFormModalProps) {
  const accounts = useAccountOptions();
  const [form, setForm] = useState<EmployeeInput>({
    fullName: employee?.fullName ?? "",
    phone: employee?.phone ?? "",
    email: employee?.email ?? "",
    position: employee?.position ?? "farm_technician",
    specialty: employee?.specialty ?? "",
    startDate: employee?.startDate ?? "",
    endDate: employee?.endDate ?? "",
    note: employee?.note ?? "",
    userId: employee?.userId ?? null,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof EmployeeInput>(key: K, value: EmployeeInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  // tài khoản đang gắn có thể đã bị khóa nên không còn trong danh sách
  const current =
    employee?.userId && !accounts?.some((a) => a.id === employee.userId)
      ? [{ value: String(employee.userId), label: `${employee.userEmail} (đã khóa)` }]
      : [];
  const accountOptions = [
    { value: "", label: "Không có tài khoản" },
    ...current,
    ...(accounts ?? [])
      .filter((a) => a.employeeId === null || a.employeeId === employee?.id)
      .map((a) => ({ value: String(a.id), label: `${a.email} · ${a.roleName}` })),
  ];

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
      title={employee ? `Sửa hồ sơ · ${employee.code}` : "Thêm nhân viên"}
      onClose={onClose}
      className="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert message={error} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Họ và tên"
            required
            autoFocus
            maxLength={255}
            value={form.fullName}
            onChange={(e) => set("fullName", e.target.value)}
          />
          <SelectField
            label="Vai trò chuyên môn"
            required
            value={form.position}
            onChange={(e) => set("position", e.target.value as Position)}
            options={Object.entries(POSITION_LABELS).map(([value, label]) => ({ value, label }))}
          />
          <TextField
            label="Số điện thoại"
            type="tel"
            maxLength={30}
            value={form.phone}
            onChange={(e) => set("phone", e.target.value)}
          />
          <TextField
            label="Email liên hệ"
            type="email"
            maxLength={255}
            value={form.email}
            onChange={(e) => set("email", e.target.value)}
          />
          <TextField
            label="Chuyên môn"
            maxLength={255}
            placeholder="VD: cấy giống, vận hành nồi hấp"
            value={form.specialty}
            onChange={(e) => set("specialty", e.target.value)}
          />
          {accounts || employee?.userId ? (
            <SelectField
              label="Tài khoản đăng nhập"
              disabled={!accounts}
              value={form.userId === null ? "" : String(form.userId)}
              onChange={(e) => set("userId", e.target.value ? Number(e.target.value) : null)}
              options={accountOptions}
            />
          ) : (
            <div />
          )}
          <TextField
            label="Ngày vào làm"
            type="date"
            value={form.startDate}
            onChange={(e) => set("startDate", e.target.value)}
          />
          <TextField
            label="Ngày nghỉ việc"
            type="date"
            min={form.startDate || undefined}
            value={form.endDate}
            onChange={(e) => set("endDate", e.target.value)}
            hint="Để trống nếu đang làm việc"
          />
        </div>
        <TextField
          label="Ghi chú"
          maxLength={500}
          value={form.note}
          onChange={(e) => set("note", e.target.value)}
        />
        <div className="flex justify-end gap-2">
          <Button variant="neutral" onClick={onClose}>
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
