"use client";

import { useState, type FormEvent } from "react";
import { notify } from "@/shared/toast";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField, type SelectOption } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import {
  BATCH_STAGES,
  type ActionResult,
  type BatchAdvanceInput,
  type BatchFormOptions,
  type BatchUpdateInput,
  type ProductionBatch,
} from "../types";
import { todayIso } from "../date";
import { BatchClimateSection } from "./BatchClimateSection";
import { BatchDiscardSection, type BatchDiscardSectionProps } from "./BatchDiscardSection";
import { BatchHarvestSection, type BatchHarvestSectionProps } from "./BatchHarvestSection";

export interface BatchDetailModalProps {
  batch: ProductionBatch;
  options: BatchFormOptions;
  canUpdate: boolean;
  canDelete: boolean;
  onAddDiscard: BatchDiscardSectionProps["onAdd"];
  onRemoveDiscard: BatchDiscardSectionProps["onRemove"];
  onLoadDiscardPhoto: BatchDiscardSectionProps["onLoadPhoto"];
  onRevertRejection: BatchDiscardSectionProps["onRevertStage"];
  onAddHarvest: BatchHarvestSectionProps["onAddHarvest"];
  onRemoveHarvest: BatchHarvestSectionProps["onRemoveHarvest"];
  onAddDryingRun: BatchHarvestSectionProps["onAddRun"];
  onRemoveDryingRun: BatchHarvestSectionProps["onRemoveRun"];
  onUpdate: (id: number, input: BatchUpdateInput) => Promise<ActionResult>;
  onAdvance: (id: number, input: BatchAdvanceInput) => Promise<ActionResult>;
  onIssueMaterials: (id: number) => Promise<ActionResult>;
  onClose: () => void;
}

type DetailFieldErrors = Partial<
  Record<"rejectedBags" | "strainSource" | "expectedEndDate" | "actualEndDate", string>
>;

export function BatchDetailModal({
  batch,
  options,
  canUpdate,
  canDelete,
  onAddDiscard,
  onRemoveDiscard,
  onLoadDiscardPhoto,
  onRevertRejection,
  onAddHarvest,
  onRemoveHarvest,
  onAddDryingRun,
  onRemoveDryingRun,
  onUpdate,
  onAdvance,
  onIssueMaterials,
  onClose,
}: BatchDetailModalProps) {
  const currentIdx = BATCH_STAGES.findIndex((s) => s.code === batch.status);
  const nextStage = currentIdx >= 0 && currentIdx < BATCH_STAGES.length - 1 ? BATCH_STAGES[currentIdx + 1] : null;

  // chỉ chặn bước sang Sấy lạnh & Đóng gói; server kiểm tra lại cùng điều kiện này
  const dryingBlocker =
    nextStage?.code !== "say_lanh_dong_goi"
      ? null
      : batch.harvests.length === 0
        ? "chưa ghi đợt hái nào"
        : batch.harvests.some((h) => h.dryingRunId === null)
          ? "còn đợt hái chưa sấy"
          : batch.dryingRuns.some((r) => !r.moistureOk)
            ? "có mẻ sấy độ ẩm cuối chưa dưới 12%"
            : null;

  const [strainSource, setStrainSource] = useState(batch.strainSource ?? "");
  const [warehouseId, setWarehouseId] = useState(batch.warehouseId ? String(batch.warehouseId) : "");
  const [binId, setBinId] = useState(batch.binId ? String(batch.binId) : "");
  const [assigneeId, setAssigneeId] = useState(batch.assigneeId ? String(batch.assigneeId) : "");
  const [expectedEndDate, setExpectedEndDate] = useState(batch.expectedEndDate ?? "");
  const [actualEndDate, setActualEndDate] = useState(batch.actualEndDate ?? "");
  const [note, setNote] = useState(batch.note ?? "");

  const [rejectedBags, setRejectedBags] = useState("0");
  const [stageNote, setStageNote] = useState("");
  const [savingInfo, setSavingInfo] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [issuingBom, setIssuingBom] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<DetailFieldErrors>({});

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

  async function handleSaveInfo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const today = todayIso();
    const nextErrors: DetailFieldErrors = {};
    if (batch.strainSource && !strainSource.trim()) {
      nextErrors.strainSource = "Nguồn giống gốc không được để trống";
    }
    if (expectedEndDate && expectedEndDate <= batch.startDate) {
      nextErrors.expectedEndDate = "Ngày dự kiến hoàn thành phải sau ngày bắt đầu";
    }
    if (actualEndDate) {
      if (actualEndDate < batch.startDate) {
        nextErrors.actualEndDate = "Ngày hoàn thành thực tế không được nhỏ hơn ngày bắt đầu";
      } else if (actualEndDate > today) {
        nextErrors.actualEndDate = "Ngày hoàn thành thực tế không được lớn hơn ngày hôm nay";
      }
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      notify.error("Thông tin chưa hợp lệ", Object.values(nextErrors)[0]);
      return;
    }

    setFieldErrors({});
    setSavingInfo(true);
    await onUpdate(batch.id, {
      strainSource: strainSource.trim() || null,
      warehouseId: warehouseId ? Number(warehouseId) : null,
      binId: binId ? Number(binId) : null,
      assigneeId: assigneeId ? Number(assigneeId) : null,
      expectedEndDate: expectedEndDate || null,
      actualEndDate: actualEndDate || null,
      note: note.trim() || null,
    });
    setSavingInfo(false);
  }

  async function handleAdvance(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!nextStage) return;

    const nextErrors: DetailFieldErrors = {};
    const rej = rejectedBags.trim() === "" ? 0 : Number(rejectedBags);
    if (!Number.isInteger(rej) || rej < 0) {
      nextErrors.rejectedBags = "Số bịch loại phải là số nguyên không âm";
    } else if (batch.rejectedBagCount + rej > batch.bagCount) {
      nextErrors.rejectedBags = `Tổng số bịch loại không được vượt quá ${batch.bagCount.toLocaleString("vi-VN")} bịch (còn lại tối đa ${batch.activeBagCount.toLocaleString("vi-VN")} bịch)`;
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      notify.error("Thông tin chuyển chặng chưa hợp lệ", Object.values(nextErrors)[0]);
      return;
    }

    setFieldErrors({});
    setAdvancing(true);
    const result = await onAdvance(batch.id, {
      toStatus: nextStage.code,
      rejectedBags: rej,
      actualEndDate: actualEndDate || null,
      note: stageNote.trim() || null,
    });
    setAdvancing(false);
    if (result.ok) {
      setRejectedBags("0");
      setStageNote("");
    }
  }

  return (
    <Modal title={`Chi tiết Lô ${batch.batchCode}`} onClose={onClose} className="max-w-3xl">
      <div className="space-y-5">
        {batch.lossWarning && (
          <Alert
            message={`Cảnh báo: tỷ lệ hao hụt ${batch.lossRatePercent.toLocaleString("vi-VN")}% đã vượt ngưỡng 3% (${batch.rejectedBagCount.toLocaleString("vi-VN")} / ${batch.bagCount.toLocaleString("vi-VN")} bịch).`}
          />
        )}
        <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm sm:grid-cols-4">
          <div>
            <div className="text-xs text-slate-500">Công thức</div>
            <div className="font-medium text-slate-900">{batch.formulaName}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Số bịch đạt / tổng</div>
            <div className="font-semibold tabular-nums text-slate-900">
              {batch.activeBagCount.toLocaleString("vi-VN")} / {batch.bagCount.toLocaleString("vi-VN")}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Bịch nhiễm / loại</div>
            <div className="font-semibold tabular-nums text-amber-700">
              {batch.rejectedBagCount.toLocaleString("vi-VN")} ({batch.lossRatePercent.toLocaleString("vi-VN")}%)
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Ngày bắt đầu</div>
            <div className="font-medium text-slate-900">{batch.startDate}</div>
          </div>
          <div className="col-span-2 sm:col-span-4">
            <div className="text-xs text-slate-500">Nguồn giống gốc</div>
            <div className="font-medium text-slate-900">{batch.strainSource ?? "Chưa ghi"}</div>
          </div>
        </div>

        <div>
          <div className="mb-2 text-xs font-semibold uppercase text-slate-500">Tiến trình 6 chặng</div>
          <div className="flex flex-wrap gap-1.5">
            {BATCH_STAGES.map((stage, idx) => {
              const done = idx < currentIdx;
              const active = idx === currentIdx;
              return (
                <Badge key={stage.code} variant={active ? "brand" : done ? "success" : "muted"}>
                  {idx + 1}. {stage.label}
                </Badge>
              );
            })}
          </div>
        </div>

        {canUpdate && nextStage && (
          <form
            noValidate
            onSubmit={handleAdvance}
            className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3"
          >
            <div className="text-sm font-semibold text-emerald-900">
              Chuyển sang chặng tiếp theo: {nextStage.label}
            </div>
            <TextField
              label="Bịch loại khác (không do mốc)"
              hint="Bịch nhiễm mốc ghi ở mục Hủy bịch nhiễm"
              type="number"
              min={0}
              step={1}
              value={rejectedBags}
              error={fieldErrors.rejectedBags}
              onChange={(e) => {
                setRejectedBags(e.target.value);
                setFieldErrors((prev) => ({ ...prev, rejectedBags: undefined }));
              }}
            />
            <TextField
              label="Ghi chú chuyển chặng"
              placeholder="Nhật ký hấp, tình trạng sợi, kiểm tra nhiễm..."
              value={stageNote}
              onChange={(e) => setStageNote(e.target.value)}
            />
            {dryingBlocker && (
              <p role="status" className="text-sm font-medium text-amber-800">
                Chưa chuyển chặng được: {dryingBlocker}. Ghi ở mục Thu hoạch &amp; sấy lạnh bên dưới.
              </p>
            )}
            <div className="flex justify-end">
              <Button type="submit" disabled={advancing || dryingBlocker !== null}>
                {advancing ? "Đang chuyển..." : `Xác nhận chuyển → ${nextStage.label}`}
              </Button>
            </div>
          </form>
        )}

        <BatchClimateSection batchId={batch.id} stage={batch.status} canUpdate={canUpdate} />

        <BatchHarvestSection
          batch={batch}
          canUpdate={canUpdate}
          canDelete={canDelete}
          onAddHarvest={onAddHarvest}
          onRemoveHarvest={onRemoveHarvest}
          onAddRun={onAddDryingRun}
          onRemoveRun={onRemoveDryingRun}
        />

        <BatchDiscardSection
          batch={batch}
          canUpdate={canUpdate}
          canDelete={canDelete}
          onAdd={onAddDiscard}
          onRemove={onRemoveDiscard}
          onRevertStage={onRevertRejection}
          onLoadPhoto={onLoadDiscardPhoto}
        />

        <form noValidate onSubmit={handleSaveInfo} className="space-y-3 rounded-lg border border-slate-200 p-3">
          <div className="text-sm font-semibold text-slate-800">Thông tin theo dõi</div>
          <TextField
            label="Nguồn giống gốc"
            maxLength={255}
            disabled={!canUpdate}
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
              disabled={!canUpdate}
              onChange={(e) => {
                setWarehouseId(e.target.value);
                setBinId("");
              }}
            />
            <SelectField
              label="Vị trí kệ"
              options={binOptions}
              value={binId}
              disabled={!canUpdate || !warehouseId}
              onChange={(e) => setBinId(e.target.value)}
            />
            <SelectField
              label="KTV phụ trách"
              options={assigneeOptions}
              value={assigneeId}
              disabled={!canUpdate}
              onChange={(e) => setAssigneeId(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              label="Ngày dự kiến hoàn thành"
              type="date"
              disabled={!canUpdate}
              value={expectedEndDate}
              error={fieldErrors.expectedEndDate}
              onChange={(e) => {
                setExpectedEndDate(e.target.value);
                setFieldErrors((prev) => ({ ...prev, expectedEndDate: undefined }));
              }}
            />
            <TextField
              label="Ngày hoàn thành thực tế"
              type="date"
              min={batch.startDate}
              max={todayIso()}
              disabled={!canUpdate}
              value={actualEndDate}
              error={fieldErrors.actualEndDate}
              onChange={(e) => {
                setActualEndDate(e.target.value);
                setFieldErrors((prev) => ({ ...prev, actualEndDate: undefined }));
              }}
            />
          </div>
          <TextField
            label="Ghi chú lô"
            disabled={!canUpdate}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {canUpdate && (
            <div className="flex justify-end">
              <Button type="submit" variant="tonal" disabled={savingInfo}>
                {savingInfo ? "Đang lưu..." : "Lưu thông tin"}
              </Button>
            </div>
          )}
        </form>

        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase text-slate-500">
              Định mức BOM đã chốt
            </span>
            {batch.materialsIssued ? (
              <Badge variant="success">Đã xuất kho nguyên liệu (FEFO)</Badge>
            ) : (
              canUpdate && (
                <Button
                  type="button"
                  size="sm"
                  variant="tonal"
                  disabled={issuingBom}
                  onClick={async () => {
                    setIssuingBom(true);
                    await onIssueMaterials(batch.id);
                    setIssuingBom(false);
                  }}
                >
                  {issuingBom ? "Đang xuất kho..." : "Xuất kho nguyên liệu (FEFO)"}
                </Button>
              )
            )}
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2">SKU</th>
                  <th className="px-3 py-2">Nguyên liệu</th>
                  <th className="px-3 py-2 text-right">Định mức lô</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batch.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2 font-mono text-slate-600">{item.sku}</td>
                    <td className="px-3 py-2 text-slate-800">{item.productName}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">
                      {item.requiredQuantity.toLocaleString("vi-VN")} {item.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <div className="mb-2 text-xs font-semibold uppercase text-slate-500">Lịch sử chuyển chặng</div>
          <div className="space-y-1.5 text-xs">
            {batch.stageLogs.map((log) => (
              <div key={log.id} className="rounded border border-slate-100 bg-slate-50 px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-800">
                    {log.fromStatus
                      ? `${BATCH_STAGES.find((s) => s.code === log.fromStatus)?.label ?? log.fromStatus} → `
                      : "Khởi tạo: "}
                    {BATCH_STAGES.find((s) => s.code === log.toStatus)?.label ?? log.toStatus}
                  </span>
                  <span className="text-slate-500">
                    {log.changedByName} · {new Date(log.changedAt).toLocaleString("vi-VN")}
                  </span>
                </div>
                {(log.rejectedBags > 0 || log.note) && (
                  <div className="mt-1 text-slate-600">
                    {log.rejectedBags > 0 && (
                      <span className="mr-2 text-amber-700">Loại {log.rejectedBags} bịch.</span>
                    )}
                    {log.note}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="button" variant="neutral" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
    </Modal>
  );
}
