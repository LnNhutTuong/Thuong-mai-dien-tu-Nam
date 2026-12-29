"use client";

import { useState, type FormEvent } from "react";
import { notify } from "@/shared/toast";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { TextField } from "@/shared/ui/TextField";
import type { ClimateValues, StageTarget } from "../climateTypes";
import { useStageTargets } from "../hooks/useStageTargets";

const FIELDS: { key: keyof ClimateValues; label: string }[] = [
  { key: "temp_min", label: "Nhiệt độ thấp nhất (°C)" },
  { key: "temp_max", label: "Nhiệt độ cao nhất (°C)" },
  { key: "humidity_min", label: "Độ ẩm thấp nhất (%)" },
  { key: "humidity_max", label: "Độ ẩm cao nhất (%)" },
  { key: "co2_max", label: "CO₂ tối đa (ppm)" },
  { key: "pressure_min", label: "Áp suất thấp nhất (Pa)" },
  { key: "pressure_max", label: "Áp suất cao nhất (Pa)" },
];

interface TargetFormProps {
  target: StageTarget;
  canUpdate: boolean;
  saving: boolean;
  onSave: (values: ClimateValues) => Promise<void>;
}

function TargetForm({ target, canUpdate, saving, onSave }: TargetFormProps) {
  const [draft, setDraft] = useState<Record<keyof ClimateValues, string>>(
    () =>
      Object.fromEntries(
        FIELDS.map(({ key }) => [key, target.values[key] === null ? "" : String(target.values[key])]),
      ) as Record<keyof ClimateValues, string>,
  );

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = Object.fromEntries(
      FIELDS.map(({ key }) => [key, draft[key].trim() === "" ? null : Number(draft[key])]),
    ) as unknown as ClimateValues;
    if (Object.values(values).some((v) => v !== null && !Number.isFinite(v))) {
      notify.error("Ngưỡng phải là số");
      return;
    }
    void onSave(values);
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-3 border-t border-slate-200 pt-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">{target.stageLabel}</h3>
        <span className="text-xs text-slate-500">{target.isDefault ? "Theo đặc tả" : "Đã chỉnh"}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {FIELDS.map(({ key, label }) => (
          <TextField
            key={key}
            label={label}
            type="number"
            step="any"
            disabled={!canUpdate}
            value={draft[key]}
            onChange={(e) => setDraft((prev) => ({ ...prev, [key]: e.target.value }))}
          />
        ))}
      </div>
      {canUpdate && (
        <div className="flex justify-end">
          <Button type="submit" size="sm" variant="tonal" disabled={saving}>
            {saving ? "Đang lưu..." : `Lưu ngưỡng ${target.stageLabel}`}
          </Button>
        </div>
      )}
    </form>
  );
}

export function ClimateTargetsModal({ canUpdate, onClose }: { canUpdate: boolean; onClose: () => void }) {
  const { targets, error, savingStage, save } = useStageTargets();

  return (
    <Modal
      title="Ngưỡng môi trường theo chặng"
      description="Được gửi xuống ThingsBoard khi lô chuyển sang chặng tương ứng. Ô để trống là không điều khiển. Lô đang ở chặng đó thì bấm “Gửi lại” trong chi tiết lô để gửi ngưỡng mới."
      className="max-w-3xl"
      onClose={onClose}
    >
      {error && <Alert message={error} />}
      {!targets && !error && <p className="text-sm text-slate-500">Đang tải...</p>}
      <div className="space-y-4">
        {targets?.map((t) => (
          <TargetForm
            key={t.stage}
            target={t}
            canUpdate={canUpdate}
            saving={savingStage === t.stage}
            onSave={(values) => save(t.stage, values)}
          />
        ))}
      </div>
    </Modal>
  );
}
