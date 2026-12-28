"use client";

import { useRef, useState, type FormEvent } from "react";
import { notify } from "@/shared/toast";
import { Button } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { SelectField } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import { photoToJpegBase64 } from "../image";
import {
  CONTAMINANTS,
  SHELF_ROW_COUNT,
  type ActionResult,
  type BatchDiscard,
  type BatchDiscardInput,
  type BatchStageLog,
  BATCH_STAGES,
  type Contaminant,
  type ProductionBatch,
} from "../types";

export interface BatchDiscardSectionProps {
  batch: ProductionBatch;
  canUpdate: boolean;
  canDelete: boolean;
  onAdd: (id: number, input: BatchDiscardInput) => Promise<ActionResult>;
  onRemove: (discardId: number) => Promise<ActionResult>;
  onRevertStage: (logId: number) => Promise<ActionResult>;
  onLoadPhoto: (discardId: number) => Promise<string>;
}

type Errors = Partial<Record<"quantity" | "photo", string>>;

export function BatchDiscardSection({
  batch,
  canUpdate,
  canDelete,
  onAdd,
  onRemove,
  onRevertStage,
  onLoadPhoto,
}: BatchDiscardSectionProps) {
  const [quantity, setQuantity] = useState("");
  const [contaminant, setContaminant] = useState<Contaminant>("trichoderma");
  const [shelfRow, setShelfRow] = useState("1");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [photo, setPhoto] = useState<{ id: number; url: string } | null>(null);
  const [deleting, setDeleting] = useState<BatchDiscard | null>(null);
  const [removing, setRemoving] = useState(false);
  const [reverting, setReverting] = useState<BatchStageLog | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // bịch loại nhập ở bước chuyển chặng không có phiếu hủy, nhưng vẫn phải sửa được khi ghi nhầm
  const stageRejections = batch.stageLogs.filter((log) => log.rejectedBags > 0);
  const stageLabel = (code: string) => BATCH_STAGES.find((s) => s.code === code)?.label ?? code;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const qty = Number(quantity);
    const next: Errors = {};
    if (!Number.isInteger(qty) || qty <= 0) next.quantity = "Nhập số bịch hủy (số nguyên lớn hơn 0)";
    else if (qty > batch.activeBagCount) {
      next.quantity = `Lô chỉ còn ${batch.activeBagCount.toLocaleString("vi-VN")} bịch`;
    }
    if (!file) next.photo = "Cần chụp hoặc chọn ảnh bịch nhiễm";
    setErrors(next);
    if (!file || Object.keys(next).length > 0) return;

    setSaving(true);
    let photoBase64: string;
    try {
      photoBase64 = await photoToJpegBase64(file);
    } catch {
      setSaving(false);
      setErrors({ photo: "Không đọc được ảnh này, hãy chọn ảnh JPG hoặc PNG" });
      return;
    }
    const result = await onAdd(batch.id, {
      quantity: qty,
      contaminant,
      shelfRow: Number(shelfRow),
      note: note.trim() || null,
      photoBase64,
    });
    setSaving(false);
    if (result.ok) {
      setQuantity("");
      setNote("");
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function togglePhoto(id: number) {
    if (photo?.id === id) {
      setPhoto(null);
      return;
    }
    try {
      setPhoto({ id, url: await onLoadPhoto(id) });
    } catch {
      notify.error("Không tải được ảnh");
    }
  }

  async function confirmRemove() {
    if (!deleting) return;
    setRemoving(true);
    await onRemove(deleting.id);
    setRemoving(false);
    setDeleting(null);
  }

  async function confirmRevert() {
    if (!reverting) return;
    setRemoving(true);
    await onRevertStage(reverting.id);
    setRemoving(false);
    setReverting(null);
  }

  return (
    <div className="space-y-2">
      <div className="text-xs font-semibold uppercase text-slate-500">Hủy bịch nhiễm</div>

      {canUpdate && batch.activeBagCount > 0 && (
        <form noValidate onSubmit={handleSubmit} className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <TextField
              label="Số bịch hủy"
              type="number"
              min={1}
              step={1}
              value={quantity}
              error={errors.quantity}
              onChange={(e) => {
                setQuantity(e.target.value);
                setErrors((prev) => ({ ...prev, quantity: undefined }));
              }}
            />
            <SelectField
              label="Loại mốc"
              options={CONTAMINANTS.map((c) => ({ value: c.code, label: c.label }))}
              value={contaminant}
              onChange={(e) => setContaminant(e.target.value as Contaminant)}
            />
            <SelectField
              label="Dãy kệ"
              options={Array.from({ length: SHELF_ROW_COUNT }, (_, i) => ({
                value: String(i + 1),
                label: `Dãy ${i + 1}`,
              }))}
              value={shelfRow}
              onChange={(e) => setShelfRow(e.target.value)}
            />
          </div>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium text-slate-700">Ảnh chụp</span>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              capture="environment"
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-slate-700 file:shadow-sm"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setErrors((prev) => ({ ...prev, photo: undefined }));
              }}
            />
            {errors.photo && <span className="mt-1 block text-xs text-red-600">{errors.photo}</span>}
          </label>
          <TextField label="Ghi chú" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>
              {saving ? "Đang ghi..." : "Ghi phiếu hủy"}
            </Button>
          </div>
        </form>
      )}

      {canUpdate && batch.activeBagCount === 0 && (
        <p className="text-xs text-slate-500">Lô không còn bịch nào để hủy.</p>
      )}

      {stageRejections.length > 0 && (
        <ul className="space-y-1.5 text-xs">
          {stageRejections.map((log) => (
            <li
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-100 bg-slate-50 px-3 py-2"
            >
              <span className="font-medium text-slate-800">
                {log.rejectedBags.toLocaleString("vi-VN")} bịch · loại khi chuyển sang {stageLabel(log.toStatus)}
              </span>
              <span className="flex items-center gap-3 text-slate-500">
                {log.changedByName} · {new Date(log.changedAt).toLocaleString("vi-VN")}
                {canDelete && (
                  <button type="button" className="text-red-600 underline" onClick={() => setReverting(log)}>
                    Xóa (ghi nhầm)
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {batch.discards.length === 0 ? (
        stageRejections.length === 0 && <p className="text-xs text-slate-500">Chưa có phiếu hủy nào.</p>
      ) : (
        <ul className="space-y-1.5 text-xs">
          {batch.discards.map((d) => (
            <li key={d.id} className="rounded border border-slate-100 bg-slate-50 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-slate-800">
                  {d.quantity.toLocaleString("vi-VN")} bịch · {d.contaminantLabel} · Dãy {d.shelfRow}
                </span>
                <span className="text-slate-500">
                  {d.createdByName} · {new Date(d.createdAt).toLocaleString("vi-VN")}
                </span>
              </div>
              {d.note && <div className="mt-1 text-slate-600">{d.note}</div>}
              <div className="mt-1 flex gap-3">
                <button type="button" className="font-medium text-brand underline" onClick={() => void togglePhoto(d.id)}>
                  {photo?.id === d.id ? "Ẩn ảnh" : "Xem ảnh"}
                </button>
                {canDelete && (
                  <button type="button" className="text-red-600 underline" onClick={() => setDeleting(d)}>
                    Xóa (ghi nhầm)
                  </button>
                )}
              </div>
              {photo?.id === d.id && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo.url} alt={`Ảnh bịch nhiễm ở dãy ${d.shelfRow}`} className="mt-2 max-h-64 rounded border border-slate-200" />
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        cancelVariant="neutral"
        open={deleting !== null}
        title="Xóa phiếu hủy?"
        description={
          deleting
            ? `Phiếu ${deleting.quantity} bịch ở dãy ${deleting.shelfRow} và ảnh sẽ bị xóa, số bịch được cộng lại vào lô. Thao tác được ghi vào nhật ký kiểm toán.`
            : ""
        }
        loading={removing}
        onConfirm={() => void confirmRemove()}
        onCancel={() => setDeleting(null)}
      />
      <ConfirmDialog
        cancelVariant="neutral"
        open={reverting !== null}
        title="Trả lại bịch đã loại?"
        description={
          reverting
            ? `${reverting.rejectedBags} bịch loại khi chuyển sang ${stageLabel(reverting.toStatus)} sẽ được cộng lại vào lô. Chặng của lô không đổi. Thao tác được ghi vào nhật ký kiểm toán.`
            : ""
        }
        loading={removing}
        onConfirm={() => void confirmRevert()}
        onCancel={() => setReverting(null)}
      />
    </div>
  );
}
