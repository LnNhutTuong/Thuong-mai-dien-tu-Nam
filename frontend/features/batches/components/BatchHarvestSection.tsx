"use client";

import { useState, type FormEvent } from "react";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { TextField } from "@/shared/ui/TextField";
import { todayIso } from "../date";
import type {
  ActionResult,
  BatchDryingRunInput,
  BatchHarvestInput,
  ProductionBatch,
} from "../types";

export interface BatchHarvestSectionProps {
  batch: ProductionBatch;
  canUpdate: boolean;
  canDelete: boolean;
  onAddHarvest: (id: number, input: BatchHarvestInput) => Promise<ActionResult>;
  onRemoveHarvest: (harvestId: number) => Promise<ActionResult>;
  onAddRun: (id: number, input: BatchDryingRunInput) => Promise<ActionResult>;
  onRemoveRun: (runId: number) => Promise<ActionResult>;
}

type Errors = Partial<Record<"date" | "kg" | "runDate" | "hours" | "temperature" | "moisture" | "dryKg", string>>;
type Deleting = { kind: "harvest" | "run"; id: number; text: string };

const num = (value: number) => value.toLocaleString("vi-VN");
const WARN = "rounded-full bg-amber-100 px-2.5 py-0.5 font-medium text-amber-800";

export function BatchHarvestSection({
  batch,
  canUpdate,
  canDelete,
  onAddHarvest,
  onRemoveHarvest,
  onAddRun,
  onRemoveRun,
}: BatchHarvestSectionProps) {
  const [harvestDate, setHarvestDate] = useState(todayIso);
  const [freshKg, setFreshKg] = useState("");
  const [harvestNote, setHarvestNote] = useState("");
  const [excluded, setExcluded] = useState<number[]>([]);
  const [runDate, setRunDate] = useState(todayIso);
  const [hours, setHours] = useState("");
  const [temperature, setTemperature] = useState("");
  const [moisture, setMoisture] = useState("");
  const [dryKg, setDryKg] = useState("");
  const [runNote, setRunNote] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState<"harvest" | "run" | null>(null);
  const [deleting, setDeleting] = useState<Deleting | null>(null);
  const [removing, setRemoving] = useState(false);

  const open = batch.status === "thu_hoach" || batch.status === "say_lanh_dong_goi";
  const waiting = batch.harvests.filter((h) => h.dryingRunId === null);
  const selected = waiting.filter((h) => !excluded.includes(h.id));
  const selectedKg = Number(selected.reduce((sum, h) => sum + h.freshKg, 0).toFixed(3));

  function clear(key: keyof Errors) {
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  async function submitHarvest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const next: Errors = {};
    if (!(Number(freshKg) > 0)) next.kg = "Nhập số kg lớn hơn 0";
    if (!harvestDate || harvestDate < batch.startDate || harvestDate > todayIso()) {
      next.date = "Ngày hái phải từ ngày bắt đầu lô đến hôm nay";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving("harvest");
    const result = await onAddHarvest(batch.id, {
      harvestDate,
      freshKg: Number(freshKg),
      note: harvestNote.trim() || null,
    });
    setSaving(null);
    if (result.ok) {
      setFreshKg("");
      setHarvestNote("");
    }
  }

  async function submitRun(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const next: Errors = {};
    const lastPicked = selected.reduce((max, h) => (h.harvestDate > max ? h.harvestDate : max), "");
    if (!runDate || runDate < lastPicked || runDate > todayIso()) {
      next.runDate = "Ngày sấy phải từ ngày hái đến hôm nay";
    }
    if (!(Number(hours) > 0 && Number(hours) <= 240)) next.hours = "Từ trên 0 đến 240 giờ";
    if (temperature === "" || !(Number(temperature) >= 0 && Number(temperature) <= 100)) {
      next.temperature = "Nhập nhiệt độ sấy";
    }
    if (moisture === "" || !(Number(moisture) >= 0 && Number(moisture) < 100)) {
      next.moisture = "Nhập độ ẩm cuối";
    }
    if (!(Number(dryKg) > 0)) next.dryKg = "Nhập số kg lớn hơn 0";
    else if (Number(dryKg) > selectedKg) next.dryKg = `Không thể lớn hơn ${num(selectedKg)} kg tươi`;
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving("run");
    const result = await onAddRun(batch.id, {
      harvestIds: selected.map((h) => h.id),
      startedDate: runDate,
      durationHours: Number(hours),
      temperatureC: Number(temperature),
      finalMoisturePercent: Number(moisture),
      dryKg: Number(dryKg),
      note: runNote.trim() || null,
    });
    setSaving(null);
    if (result.ok) {
      setHours("");
      setTemperature("");
      setMoisture("");
      setDryKg("");
      setRunNote("");
      setExcluded([]);
    }
  }

  async function confirmRemove() {
    if (!deleting) return;
    setRemoving(true);
    await (deleting.kind === "harvest" ? onRemoveHarvest(deleting.id) : onRemoveRun(deleting.id));
    setRemoving(false);
    setDeleting(null);
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase text-slate-500">Thu hoạch &amp; sấy lạnh</span>
        <span className="text-xs text-slate-600">
          Tổng tươi: <b>{batch.freshYieldKg === null ? "—" : `${num(batch.freshYieldKg)} kg`}</b> · Tổng khô:{" "}
          <b>{batch.dryYieldKg === null ? "—" : `${num(batch.dryYieldKg)} kg`}</b>
        </span>
      </div>

      {!open && batch.harvests.length === 0 && (
        <p className="text-xs text-slate-500">Ghi được đợt hái khi lô tới chặng Thu hoạch.</p>
      )}

      {canUpdate && open && (
        <form noValidate onSubmit={submitHarvest} className="space-y-3 rounded-lg border border-slate-200 p-3">
          <div className="text-sm font-semibold text-slate-800">Ghi đợt hái</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <TextField
              label="Ngày hái"
              type="date"
              min={batch.startDate}
              max={todayIso()}
              value={harvestDate}
              error={errors.date}
              onChange={(e) => {
                setHarvestDate(e.target.value);
                clear("date");
              }}
            />
            <TextField
              label="Nấm tươi (kg)"
              type="number"
              min={0}
              step="0.001"
              value={freshKg}
              error={errors.kg}
              onChange={(e) => {
                setFreshKg(e.target.value);
                clear("kg");
              }}
            />
            <TextField
              label="Ghi chú đợt hái"
              maxLength={500}
              value={harvestNote}
              onChange={(e) => setHarvestNote(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">Hái thêm cùng ngày sẽ cộng dồn, trừ khi đợt đó đã sấy.</p>
            <Button type="submit" disabled={saving !== null}>
              {saving === "harvest" ? "Đang ghi..." : "Thêm đợt hái"}
            </Button>
          </div>
        </form>
      )}

      {batch.harvests.length > 0 && (
        <ul className="space-y-1.5 text-xs">
          {batch.harvests.map((h) => (
            <li
              key={h.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-100 bg-slate-50 px-3 py-2"
            >
              <label className="flex items-center gap-2">
                {canUpdate && open && h.dryingRunId === null && (
                  <input
                    type="checkbox"
                    aria-label={`Đưa đợt hái ${h.harvestDate} vào mẻ sấy`}
                    checked={!excluded.includes(h.id)}
                    onChange={(e) => {
                      setExcluded((prev) => (e.target.checked ? prev.filter((id) => id !== h.id) : [...prev, h.id]));
                      clear("dryKg");
                    }}
                  />
                )}
                <span className="font-medium text-slate-800">
                  {h.harvestDate} · {num(h.freshKg)} kg tươi
                </span>
                {h.note && <span className="text-slate-600">· {h.note}</span>}
              </label>
              <span className="flex items-center gap-2 text-slate-500">
                <Badge variant={h.dryingRunId === null ? "muted" : "success"}>
                  {h.dryingRunId === null ? "Chờ sấy" : "Đã sấy"}
                </Badge>
                {h.createdByName}
                {canDelete && h.dryingRunId === null && (
                  <button
                    type="button"
                    className="text-red-600 underline"
                    onClick={() =>
                      setDeleting({ kind: "harvest", id: h.id, text: `Đợt hái ${h.harvestDate}, ${num(h.freshKg)} kg` })
                    }
                  >
                    Xóa
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {canUpdate && open && selected.length > 0 && (
        <form
          noValidate
          onSubmit={submitRun}
          className="space-y-3 rounded-lg border border-sky-200 bg-sky-50/50 p-3"
        >
          <div className="text-sm font-semibold text-sky-900">
            Ghi mẻ sấy lạnh: {selected.length} đợt, {num(selectedKg)} kg tươi
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <TextField
              label="Ngày sấy"
              type="date"
              max={todayIso()}
              value={runDate}
              error={errors.runDate}
              onChange={(e) => {
                setRunDate(e.target.value);
                clear("runDate");
              }}
            />
            <TextField
              label="Thời gian sấy (giờ)"
              type="number"
              min={0}
              step="0.5"
              value={hours}
              error={errors.hours}
              onChange={(e) => {
                setHours(e.target.value);
                clear("hours");
              }}
            />
            <TextField
              label="Nhiệt độ (°C)"
              hint="Yêu cầu 20–30°C"
              type="number"
              step="0.1"
              value={temperature}
              error={errors.temperature}
              onChange={(e) => {
                setTemperature(e.target.value);
                clear("temperature");
              }}
            />
            <TextField
              label="Độ ẩm cuối (%)"
              hint="Yêu cầu dưới 12%"
              type="number"
              min={0}
              step="0.1"
              value={moisture}
              error={errors.moisture}
              onChange={(e) => {
                setMoisture(e.target.value);
                clear("moisture");
              }}
            />
            <TextField
              label="Cân nấm khô (kg)"
              type="number"
              min={0}
              step="0.001"
              value={dryKg}
              error={errors.dryKg}
              onChange={(e) => {
                setDryKg(e.target.value);
                clear("dryKg");
              }}
            />
            <TextField
              label="Ghi chú mẻ sấy"
              maxLength={500}
              value={runNote}
              onChange={(e) => setRunNote(e.target.value)}
            />
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={saving !== null}>
              {saving === "run" ? "Đang ghi..." : "Ghi mẻ sấy"}
            </Button>
          </div>
        </form>
      )}

      {batch.dryingRuns.length > 0 && (
        <ul className="space-y-1.5 text-xs">
          {batch.dryingRuns.map((r, idx) => (
            <li key={r.id} className="rounded border border-sky-100 bg-sky-50/40 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-slate-800">
                  Mẻ sấy {idx + 1} · {r.startedDate} · {num(r.freshKg)} kg tươi → {num(r.dryKg)} kg khô (tỷ lệ{" "}
                  {num(r.freshToDryRatio)} : 1)
                </span>
                <span className="text-slate-500">{r.createdByName}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-slate-600">
                <span>
                  {num(r.durationHours)} giờ · {num(r.temperatureC)}°C · ẩm cuối {num(r.finalMoisturePercent)}%
                </span>
                {!r.temperatureOk && <span className={WARN}>Nhiệt độ ngoài 20–30°C</span>}
                {!r.moistureOk && <span className={WARN}>Độ ẩm chưa dưới 12%</span>}
                {r.note && <span>· {r.note}</span>}
                {canDelete && (
                  <button
                    type="button"
                    className="text-red-600 underline"
                    onClick={() => setDeleting({ kind: "run", id: r.id, text: `Mẻ sấy ${idx + 1} ngày ${r.startedDate}` })}
                  >
                    Xóa (ghi nhầm)
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        cancelVariant="neutral"
        open={deleting !== null}
        title={deleting?.kind === "run" ? "Xóa mẻ sấy?" : "Xóa đợt hái?"}
        description={
          deleting
            ? `${deleting.text} sẽ bị xóa và sản lượng tổng được tính lại.${deleting.kind === "run" ? " Các đợt hái trong mẻ trở về trạng thái chờ sấy." : ""} Thao tác được ghi vào nhật ký kiểm toán.`
            : ""
        }
        loading={removing}
        onConfirm={() => void confirmRemove()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
