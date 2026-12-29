"use client";

import { useMemo, useState, type FormEvent } from "react";
import { notify } from "@/shared/toast";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField, type SelectOption } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import type { ActionResult, BatchCreateInput, BatchFormOptions, SubstrateFormula } from "../types";

export interface BatchCreateModalProps {
  formulas: readonly SubstrateFormula[];
  options: BatchFormOptions;
  onSubmit: (input: BatchCreateInput) => Promise<ActionResult>;
  onClose: () => void;
}

type CreateFieldErrors = Partial<
  Record<"formulaId" | "bagCount" | "strainSource" | "startDate" | "expectedEndDate", string>
>;

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function BatchCreateModal({ formulas, options, onSubmit, onClose }: BatchCreateModalProps) {
  const [formulaId, setFormulaId] = useState(formulas[0] ? String(formulas[0].id) : "");
  const [bagCount, setBagCount] = useState("1000");
  const [strainSource, setStrainSource] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [binId, setBinId] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [startDate, setStartDate] = useState(todayIso);
  const [expectedEndDate, setExpectedEndDate] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<CreateFieldErrors>({});

  const selectedFormula = useMemo(
    () => formulas.find((f) => String(f.id) === formulaId) ?? null,
    [formulas, formulaId],
  );

  const parsedBags = Number(bagCount);
  const scaledPreview = useMemo(() => {
    if (!selectedFormula || !Number.isFinite(parsedBags) || parsedBags <= 0) return [];
    const ratio = parsedBags / selectedFormula.baseBagCount;
    return selectedFormula.items.map((item) => ({
      ...item,
      scaledQuantity: Number((item.quantity * ratio).toFixed(4)),
    }));
  }, [selectedFormula, parsedBags]);

  const formulaOptions: SelectOption[] = formulas.map((f) => ({
    value: String(f.id),
    label: `${f.name} (cơ sở ${f.baseBagCount.toLocaleString("vi-VN")} bịch)`,
  }));
  const warehouseOptions: SelectOption[] = [
    { value: "", label: "-- Chưa gán kho --" },
    ...options.warehouses.map((w) => ({ value: String(w.id), label: `${w.code} · ${w.name}` })),
  ];
  const binOptions: SelectOption[] = [
    { value: "", label: "-- Chưa gán kệ --" },
    ...options.bins
      .filter((b) => warehouseId && String(b.warehouseId) === warehouseId)
      .map((b) => ({ value: String(b.id), label: b.code })),
  ];
  const assigneeOptions: SelectOption[] = [
    { value: "", label: "-- Chưa phân công --" },
    ...options.assignees.map((a) => ({ value: String(a.id), label: `${a.fullName} (${a.email})` })),
  ];

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const nextErrors: CreateFieldErrors = {};
    if (!formulaId) {
      nextErrors.formulaId = "Hãy tạo công thức phôi trước khi mở Lô sản xuất";
    }
    if (!bagCount.trim() || !Number.isInteger(parsedBags) || parsedBags <= 0) {
      nextErrors.bagCount = "Số bịch phải là số nguyên lớn hơn 0";
    }
    if (!strainSource.trim()) {
      nextErrors.strainSource = "Vui lòng nhập nguồn giống gốc";
    }
    const today = todayIso();
    if (!startDate) {
      nextErrors.startDate = "Vui lòng chọn ngày bắt đầu";
    } else if (startDate > today) {
      nextErrors.startDate = "Ngày bắt đầu không được lớn hơn ngày hôm nay";
    }
    if (startDate && expectedEndDate && expectedEndDate <= startDate) {
      nextErrors.expectedEndDate = "Ngày dự kiến hoàn thành phải sau ngày bắt đầu";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      notify.error("Thông tin chưa hợp lệ", Object.values(nextErrors)[0]);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    const result = await onSubmit({
      formulaId: Number(formulaId),
      strainSource: strainSource.trim(),
      bagCount: parsedBags,
      warehouseId: warehouseId ? Number(warehouseId) : null,
      binId: binId ? Number(binId) : null,
      assigneeId: assigneeId ? Number(assigneeId) : null,
      startDate,
      expectedEndDate: expectedEndDate || null,
      note: note.trim() || null,
    });
    setSaving(false);
    if (result.ok) onClose();
  }

  return (
    <Modal title="Tạo Lô sản xuất mới" onClose={onClose} className="max-w-2xl">
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectField
            label="Công thức phôi"
            required
            options={formulaOptions}
            value={formulaId}
            error={fieldErrors.formulaId}
            onChange={(e) => {
              setFormulaId(e.target.value);
              setFieldErrors((prev) => ({ ...prev, formulaId: undefined }));
            }}
          />
          <TextField
            label="Số bịch sản xuất"
            type="number"
            min={1}
            step={1}
            required
            value={bagCount}
            error={fieldErrors.bagCount}
            onChange={(e) => {
              setBagCount(e.target.value);
              setFieldErrors((prev) => ({ ...prev, bagCount: undefined }));
            }}
          />
        </div>

        <TextField
          label="Nguồn giống gốc"
          required
          maxLength={255}
          placeholder="Ví dụ: VCD-F1 đợt 12/2026, Trại giống ABC"
          value={strainSource}
          error={fieldErrors.strainSource}
          onChange={(e) => {
            setStrainSource(e.target.value);
            setFieldErrors((prev) => ({ ...prev, strainSource: undefined }));
          }}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SelectField
            label="Kho / Nhà trồng"
            options={warehouseOptions}
            value={warehouseId}
            onChange={(e) => {
              setWarehouseId(e.target.value);
              setBinId("");
            }}
          />
          <SelectField
            label="Vị trí kệ"
            options={binOptions}
            value={binId}
            disabled={!warehouseId}
            onChange={(e) => setBinId(e.target.value)}
          />
          <SelectField
            label="KTV phụ trách"
            options={assigneeOptions}
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField
            label="Ngày bắt đầu"
            type="date"
            max={todayIso()}
            required
            value={startDate}
            error={fieldErrors.startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setFieldErrors((prev) => ({ ...prev, startDate: undefined, expectedEndDate: undefined }));
            }}
          />
          <TextField
            label="Ngày dự kiến hoàn thành"
            type="date"
            value={expectedEndDate}
            error={fieldErrors.expectedEndDate}
            onChange={(e) => {
              setExpectedEndDate(e.target.value);
              setFieldErrors((prev) => ({ ...prev, expectedEndDate: undefined }));
            }}
          />
        </div>

        <TextField
          label="Ghi chú"
          placeholder="Ghi chú phối trộn..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        {scaledPreview.length > 0 && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="mb-2 text-xs font-semibold uppercase text-slate-600">
              Định mức nguyên liệu quy đổi (sẽ chốt cứng khi tạo Lô)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-slate-500">
                    <th className="py-1 pr-3">SKU</th>
                    <th className="py-1 pr-3">Nguyên liệu</th>
                    <th className="py-1 text-right">Cần dùng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {scaledPreview.map((item) => (
                    <tr key={item.id}>
                      <td className="py-1.5 pr-3 font-mono text-slate-600">{item.sku}</td>
                      <td className="py-1.5 pr-3 text-slate-800">{item.productName}</td>
                      <td className="py-1.5 text-right font-semibold tabular-nums text-slate-900">
                        {item.scaledQuantity.toLocaleString("vi-VN")} {item.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="neutral" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={saving || formulas.length === 0}>
            {saving ? "Đang tạo..." : "Tạo Lô (VCD-YYYY-NNN)"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
