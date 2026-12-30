"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { PrintModal } from "@/shared/ui/PrintModal";
import { formatViDate } from "../format";
import { useLabelCartons } from "../hooks/useLabelCartons";
import type { InventoryLot } from "../types";

const MAX_LABELS = 500; // mỗi lần in, để trình duyệt không bị đơ

interface LabelData {
  key: string;
  name: string;
  qrText: string;
  code: string;
  lines: string[];
}

function Label({ label, qr }: { label: LabelData; qr: string }) {
  return (
    <div className="flex w-[90mm] max-w-full break-inside-avoid items-center gap-2 border border-dashed border-slate-400 p-2 text-black">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qr} alt={`Mã QR ${label.code}`} className="h-[28mm] w-[28mm] shrink-0" />
      <div className="min-w-0 text-[11px] leading-snug">
        <div className="text-xs font-bold">{label.name}</div>
        <div className="break-all font-mono text-xs font-bold">{label.code}</div>
        {label.lines.map((line) => (
          <div key={line}>{line}</div>
        ))}
        <div className="text-[9px] text-slate-600">Tem kho nội bộ</div>
      </div>
    </div>
  );
}

function dateLines(lot: InventoryLot): string[] {
  return [
    lot.mfgDate ? `NSX: ${formatViDate(lot.mfgDate)}` : null,
    lot.expiryDate ? `HSD: ${formatViDate(lot.expiryDate)}` : null,
  ].filter((line): line is string => line !== null);
}

/** Số tem hợp lệ của một lô; 0 nghĩa là bỏ qua lô đó. null = nhập sai. */
function toCount(value: string): number | null {
  const count = Number(value);
  return value.trim() !== "" && Number.isInteger(count) && count >= 0 && count <= MAX_LABELS ? count : null;
}

/** Tem QR dán lên hộp/thùng để thủ kho quét khi xuất (FR-ERP-10). Mã QR sinh từ mã lô nên lô nào cũng có. */
export function LotLabelModal({ lots, onClose }: { lots: InventoryLot[]; onClose: () => void }) {
  const { data: cartonData, error } = useLabelCartons(
    lots.filter((lot) => lot.productType === "finished_good").map((lot) => lot.id),
  );
  const [kind, setKind] = useState<"lot" | "carton">("lot");
  const [copies, setCopies] = useState<Record<number, string>>({});
  const [qrs, setQrs] = useState<Record<string, string>>({});

  const copiesOf = (lot: InventoryLot) => copies[lot.id] ?? "1";
  const counts = lots.map((lot) => toCount(copiesOf(lot)));
  const total = counts.reduce<number>((sum, count) => sum + (count ?? 0), 0);
  const copiesError = counts.includes(null)
    ? `Số tem mỗi lô phải là số nguyên từ 0 đến ${MAX_LABELS}`
    : total > MAX_LABELS
      ? `Mỗi lần in tối đa ${MAX_LABELS} tem, hãy chia nhỏ`
      : total === 0
        ? "Chưa có tem nào để in"
        : null;

  const boxLabels: LabelData[] = copiesError
    ? []
    : lots.flatMap((lot, position) =>
        Array.from({ length: counts[position] ?? 0 }, (_, index) => ({
          key: `${lot.id}-${index}`,
          name: lot.productName,
          qrText: lot.lotCode,
          code: lot.lotCode,
          lines: [...dateLines(lot), ...(lot.productionBatchCode ? [`Lô SX: ${lot.productionBatchCode}`] : [])],
        })),
      );
  const cartonLabels: LabelData[] = lots.flatMap((lot) => {
    const cartons = cartonData[lot.id]?.cartons ?? [];
    return cartons.map((carton) => ({
      key: carton.sscc,
      name: lot.productName,
      qrText: `00${carton.sscc}`, // AI 00 của GS1: khung quét xuất kho đọc được
      code: `(00) ${carton.sscc}`,
      lines: [
        `Thùng ${carton.seq}/${cartons.length}: ${carton.quantity.toLocaleString("vi-VN")} ${lot.unit}`,
        `Lô ${lot.lotCode}`,
        ...dateLines(lot),
      ],
    }));
  });
  const labels = kind === "carton" ? cartonLabels : boxLabels;

  // các tem giống nhau dùng chung một ảnh QR
  const wanted = [...new Set(labels.map((label) => label.qrText))].join("\n");
  useEffect(() => {
    if (!wanted) return;
    let active = true;
    Promise.all(
      wanted
        .split("\n")
        .map(async (text) => [text, await QRCode.toDataURL(text, { width: 240, margin: 1 })] as const),
    ).then((pairs) => {
      if (active) setQrs((current) => ({ ...current, ...Object.fromEntries(pairs) }));
    });
    return () => {
      active = false;
    };
  }, [wanted]);

  const ready = labels.length > 0 && labels.every((label) => qrs[label.qrText]);
  const finished = lots.filter((lot) => lot.productType === "finished_good");
  const testCodes = finished.some((lot) => cartonData[lot.id]?.testCodes);

  function fillFromStock() {
    setCopies((current) => ({
      ...current,
      ...Object.fromEntries(
        finished.map((lot) => [lot.id, String(Math.min(MAX_LABELS, Math.ceil(lot.quantityOnHand)))]),
      ),
    }));
  }

  const toolbar = (
    <div className="space-y-3">
      {error && <Alert message={error} />}
      {cartonLabels.length > 0 && (
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1">
          {(["lot", "carton"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={kind === value}
              onClick={() => setKind(value)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold",
                kind === value ? "bg-white text-slate-900 shadow-sm" : "text-slate-600",
              )}
            >
              {value === "lot" ? "Tem hộp" : `Tem thùng (${cartonLabels.length})`}
            </button>
          ))}
        </div>
      )}
      {kind === "lot" ? (
        <>
          <div className="max-h-44 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
            {lots.map((lot) => (
              <label key={lot.id} className="flex items-center gap-3 px-3 py-1.5 text-xs">
                <span className="min-w-0 flex-1">
                  <span className="font-mono font-semibold text-slate-900">{lot.lotCode}</span>
                  <span className="ml-2 text-slate-500">
                    {lot.productName}, tồn {lot.quantityOnHand.toLocaleString("vi-VN")} {lot.unit}
                  </span>
                </span>
                <input
                  type="number"
                  min={0}
                  max={MAX_LABELS}
                  aria-label={`Số tem lô ${lot.lotCode}`}
                  aria-invalid={toCount(copiesOf(lot)) === null}
                  value={copiesOf(lot)}
                  onChange={(e) => setCopies((current) => ({ ...current, [lot.id]: e.target.value }))}
                  className="w-20 shrink-0 rounded-lg border border-slate-300 px-2 py-1 text-right text-sm aria-[invalid=true]:border-red-500"
                />
                <span className="text-slate-500">tem</span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {finished.length > 0 && (
              <Button size="sm" variant="tonal" onClick={fillFromStock}>
                Số tem bằng số lượng tồn
              </Button>
            )}
            <span className={cn("text-xs", copiesError ? "font-medium text-red-600" : "text-slate-600")}>
              {copiesError ?? `Sẽ in ${total} tem`}
            </span>
          </div>
        </>
      ) : (
        <p className="text-xs text-slate-600">
          Sẽ in {cartonLabels.length} tem thùng.
          {testCodes && (
            <span className="ml-1 text-amber-700">
              Mã thùng đang là mã thử nghiệm, chỉ dùng trong kho, không dán lên hàng bán.
            </span>
          )}
        </p>
      )}
    </div>
  );

  return (
    <PrintModal
      title={lots.length === 1 ? `Tem QR lô ${lots[0].lotCode}` : `In tem QR cho ${lots.length} lô`}
      ready={ready}
      onClose={onClose}
      toolbar={toolbar}
    >
      <div className="flex flex-wrap gap-[4mm]">
        {labels.map((label) =>
          qrs[label.qrText] ? <Label key={label.key} label={label} qr={qrs[label.qrText]} /> : null,
        )}
      </div>
    </PrintModal>
  );
}
