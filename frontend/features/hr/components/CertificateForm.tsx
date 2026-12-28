"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/Button";
import { SelectField } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import type { ActionResult } from "../hooks/useEmployees";
import { CERTIFICATE_LABELS, type Certificate, type CertificateInput, type CertificateType } from "../types";

export interface CertificateFormProps {
  certificate: Certificate | null;
  onSubmit: (input: CertificateInput) => Promise<ActionResult>;
  onDone: () => void;
}

/** Ngày hôm nay theo giờ máy người dùng, dạng yyyy-mm-dd. */
function today(): string {
  return new Date().toLocaleDateString("sv-SE");
}

export function CertificateForm({ certificate, onSubmit, onDone }: CertificateFormProps) {
  const [form, setForm] = useState<CertificateInput>({
    certType: certificate?.certType ?? "food_safety",
    name: certificate?.name ?? "",
    certificateNo: certificate?.certificateNo ?? "",
    issuer: certificate?.issuer ?? "",
    issuedDate: certificate?.issuedDate ?? "",
    expiryDate: certificate?.expiryDate ?? "",
    note: certificate?.note ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof CertificateInput>(key: K, value: CertificateInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const result = await onSubmit(form);
    setSaving(false);
    if (result.ok) onDone();
    else setError(result.error);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="text-sm font-semibold text-slate-800">
        {certificate ? "Sửa chứng chỉ" : "Thêm chứng chỉ"}
      </p>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          label="Loại"
          value={form.certType}
          onChange={(e) => set("certType", e.target.value as CertificateType)}
          options={Object.entries(CERTIFICATE_LABELS).map(([value, label]) => ({ value, label }))}
        />
        {form.certType === "other" ? (
          <TextField
            label="Tên chứng chỉ"
            required
            maxLength={255}
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
          />
        ) : (
          <div />
        )}
        <TextField
          label="Số chứng chỉ"
          maxLength={100}
          value={form.certificateNo}
          onChange={(e) => set("certificateNo", e.target.value)}
        />
        <TextField
          label="Nơi cấp"
          maxLength={255}
          value={form.issuer}
          onChange={(e) => set("issuer", e.target.value)}
        />
        <TextField
          label="Ngày cấp"
          type="date"
          required
          max={today()}
          value={form.issuedDate}
          onChange={(e) => set("issuedDate", e.target.value)}
        />
        <TextField
          label="Ngày hết hạn"
          type="date"
          min={form.issuedDate || undefined}
          value={form.expiryDate}
          onChange={(e) => set("expiryDate", e.target.value)}
          hint="Để trống nếu không thời hạn"
        />
      </div>
      <TextField label="Ghi chú" maxLength={500} value={form.note} onChange={(e) => set("note", e.target.value)} />
      <div className="flex justify-end gap-2">
        <Button variant="neutral" size="sm" onClick={onDone}>
          Hủy
        </Button>
        <Button type="submit" size="sm" disabled={saving}>
          {saving ? "Đang lưu..." : "Lưu chứng chỉ"}
        </Button>
      </div>
    </form>
  );
}
