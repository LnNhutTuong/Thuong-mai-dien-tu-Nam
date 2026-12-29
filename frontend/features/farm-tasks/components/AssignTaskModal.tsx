"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField } from "@/shared/ui/SelectField";
import { useAssignees } from "../hooks/useAssignees";
import { ALERT_LABELS, POSITION_LABELS, type ActionResult, type FarmTask } from "../types";

export interface AssignTaskModalProps {
  task: FarmTask;
  onSubmit: (employeeId: number) => Promise<ActionResult>;
  onClose: () => void;
}

export function AssignTaskModal({ task, onSubmit, onClose }: AssignTaskModalProps) {
  const { people, error: loadError } = useAssignees();
  const [employeeId, setEmployeeId] = useState(task.assigneeId ?? 0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const result = await onSubmit(employeeId);
    setSaving(false);
    if (result.ok) onClose();
    else setError(result.error);
  }

  return (
    <Modal title={`Giao phiếu ${task.code}`} description={`${ALERT_LABELS[task.alertType]} ${task.location}`} onClose={onClose}>
      <form noValidate onSubmit={handleSubmit} className="space-y-3">
        {(error || loadError) && <Alert message={error ?? loadError ?? ""} />}
        <SelectField
          label="Người làm"
          required
          value={employeeId || ""}
          onChange={(e) => setEmployeeId(Number(e.target.value))}
          options={[
            { value: "", label: people ? "— Chọn nhân viên —" : "Đang tải..." },
            ...(people ?? []).map((p) => ({
              value: String(p.id),
              label: `${p.name} · ${POSITION_LABELS[p.position]}${p.onDuty ? " (đang trực)" : ""}`,
            })),
          ]}
        />
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="neutral" onClick={onClose}>
            Đóng
          </Button>
          <Button type="submit" disabled={saving || !employeeId || employeeId === task.assigneeId}>
            {saving ? "Đang giao..." : "Giao việc"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
