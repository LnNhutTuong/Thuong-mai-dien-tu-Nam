"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import { ALERT_LABELS, type ActionResult, type AlertType, type Severity, type SimulateInput } from "../types";

export interface SimulateAlertModalProps {
  onSubmit: (input: SimulateInput) => Promise<ActionResult>;
  onClose: () => void;
}

/** Số liệu mẫu vượt ngưỡng trong đặc tả, chỉ để chạy thử. */
const SAMPLES: Record<AlertType, { location: string; value: string; unit: string }> = {
  co2_high: { location: "Dãy 1", value: "1250", unit: "ppm" },
  ro_water_low: { location: "Bồn RO", value: "18", unit: "%" },
  mold_detected: { location: "Dãy 4", value: "", unit: "" },
  temperature_abnormal: { location: "Dãy 2", value: "33", unit: "°C" },
  humidity_abnormal: { location: "Dãy 3", value: "62", unit: "%" },
  pressure_low: { location: "Phòng cấy", value: "2", unit: "Pa" },
  other: { location: "", value: "", unit: "" },
};

export function SimulateAlertModal({ onSubmit, onClose }: SimulateAlertModalProps) {
  const [alertType, setAlertType] = useState<AlertType>("co2_high");
  const [form, setForm] = useState(SAMPLES.co2_high);
  const [severity, setSeverity] = useState<Severity | "">("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const value = form.value.trim() === "" ? null : Number(form.value.replace(",", "."));
  const badValue = value !== null && !Number.isFinite(value);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (badValue) return;
    setSaving(true);
    setError(null);
    const result = await onSubmit({
      alertType,
      location: form.location,
      value,
      unit: value === null ? null : form.unit,
      severity: severity || null,
    });
    setSaving(false);
    if (result.ok) onClose();
    else setError(result.error);
  }

  return (
    <Modal title="Giả lập cảnh báo" description="Thay cho ThingsBoard khi chạy thử. Phiếu tạo ra được ghi nguồn Giả lập." onClose={onClose}>
      <form noValidate onSubmit={handleSubmit} className="space-y-3">
        {error && <Alert message={error} />}
        <SelectField
          label="Loại cảnh báo"
          value={alertType}
          onChange={(e) => {
            const next = e.target.value as AlertType;
            setAlertType(next);
            setForm(SAMPLES[next]);
          }}
          options={Object.entries(ALERT_LABELS).map(([v, label]) => ({ value: v, label }))}
        />
        <TextField
          label="Vị trí"
          maxLength={100}
          placeholder="Dãy 4"
          value={form.location}
          onChange={(e) => setForm({ ...form, location: e.target.value })}
        />
        <TextField
          label={form.unit ? `Số đo (${form.unit})` : "Số đo"}
          inputMode="decimal"
          value={form.value}
          error={badValue ? "Hãy nhập số" : undefined}
          onChange={(e) => setForm({ ...form, value: e.target.value })}
        />
        <SelectField
          label="Mức độ"
          value={severity}
          onChange={(e) => setSeverity(e.target.value as Severity | "")}
          options={[
            { value: "", label: "Theo loại (mốc là khẩn)" },
            { value: "urgent", label: "Khẩn, hạn 30 phút" },
            { value: "normal", label: "Thường, hạn 2 giờ" },
          ]}
        />
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="neutral" onClick={onClose}>
            Đóng
          </Button>
          <Button type="submit" disabled={saving || badValue}>
            {saving ? "Đang gửi..." : "Gửi cảnh báo"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
