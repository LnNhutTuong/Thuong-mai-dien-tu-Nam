"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import type { ActionResult } from "../hooks/useEmployees";
import { POSITION_LABELS, type Employee, type EmployeeInput, type Position } from "../types";

export interface EmployeeFormModalProps {
  employee: Employee | null;
  onSubmit: (input: EmployeeInput) => Promise<ActionResult>;
  onClose: () => void;
}

export function EmployeeFormModal({ employee, onSubmit, onClose }: EmployeeFormModalProps) {
  const [form, setForm] = useState<EmployeeInput>({
    fullName: employee?.fullName ?? "",
    phone: employee?.phone ?? "",
    email: employee?.email ?? "",
    position: employee?.position ?? "farm_technician",
    specialty: employee?.specialty ?? "",
    startDate: employee?.startDate ?? "",
    endDate: employee?.endDate ?? "",
    note: employee?.note ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof EmployeeInput>(key: K, value: EmployeeInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const account = employee?.userEmail
    ? `${employee.userEmail} · ${employee.userRoleName}${employee.userActive ? "" : " (đã khóa)"}`
    : "Chưa có";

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
            hint={employee?.userEmail ? "Cũng là tên hiển thị của tài khoản đăng nhập" : undefined}
          />
          <SelectField
            label="Chức danh"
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
          <TextField
            label="Tài khoản đăng nhập"
            disabled
            value={account}
            hint="Super Admin gắn ở mục Tài khoản & phân quyền"
          />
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
