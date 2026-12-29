"use client";

import { CheckCircle2, ScanLine } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/Button";
import { TextField } from "@/shared/ui/TextField";
import type { ShipScan } from "../types";
import { QrScanner } from "./QrScanner";

export interface ShipScanPanelProps {
  scan: ShipScan | null;
  loadError: string | null;
  canScan: boolean;
  onScan: (code: string) => Promise<string | null>;
  onReload: () => void;
}

export function ShipScanPanel({ scan, loadError, canScan, onScan, onReload }: ShipScanPanelProps) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | undefined>();

  if (!scan) {
    return loadError ? (
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-800">
        <span>Không tải được trạng thái quét mã: {loadError}</span>
        <Button size="sm" variant="neutral" onClick={onReload}>
          Tải lại
        </Button>
      </div>
    ) : (
      <p className="text-xs text-slate-500">Đang tải trạng thái quét mã...</p>
    );
  }
  if (scan.lots.length === 0) return null;

  const done = scan.lots.filter((lot) => lot.scannedAt).length;

  async function send(value: string) {
    // Xóa ô ngay để máy quét bắn mã tiếp theo không bị nối vào mã cũ
    setCode("");
    setError(undefined);
    setError((await onScan(value)) ?? undefined);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = code.trim();
    if (!value) {
      setError("Quét hoặc gõ mã hộp, thùng trước");
      return;
    }
    await send(value);
  }

  return (
    <section
      aria-label="Quét mã xác nhận lô"
      className={`rounded-lg border p-3 ${
        scan.required && !scan.complete ? "border-amber-400 bg-amber-50/50" : "border-slate-200"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <ScanLine className="h-4 w-4 text-brand" />
          Quét mã xác nhận lô
        </h3>
        <p className="text-xs font-semibold text-slate-700">
          Đúng lô {done}/{scan.lots.length}
        </p>
      </div>
      <p className="mt-0.5 text-xs text-slate-600">
        {scan.complete
          ? "Đã xác nhận đủ các lô."
          : scan.required
            ? "Phải quét đủ các lô mới xuất kho được."
            : "Không bắt buộc. Quét để chắc chắn lấy đúng lô."}
      </p>

      <ul className="mt-2 divide-y divide-slate-200 border-y border-slate-200">
        {scan.lots.map((lot) => (
          <li key={lot.lotId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
            <div className="min-w-0 flex-1 basis-48">
              <div className="break-all font-mono font-semibold text-slate-900">{lot.lotCode}</div>
              <div className="text-slate-600">
                {lot.productName}: {lot.quantity.toLocaleString("vi-VN")} {lot.unit}, {lot.warehouseName}
                {lot.binCode ? `, kệ ${lot.binCode}` : ""}
              </div>
            </div>
            {lot.scannedAt ? (
              <span
                title={lot.scannedCode ? `Mã đã quét: ${lot.scannedCode}` : undefined}
                className="inline-flex items-center gap-1 font-semibold text-emerald-700"
              >
                <CheckCircle2 className="h-4 w-4" />
                Đã quét đúng
              </span>
            ) : (
              <span className="text-slate-500">Chưa quét</span>
            )}
          </li>
        ))}
      </ul>

      {canScan && !scan.complete && (
        <div className="mt-2 space-y-2">
          <QrScanner onRead={send} onFail={setError} />
          <form noValidate onSubmit={(e) => void submit(e)} className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <TextField
                label="Mã hộp hoặc thùng"
                placeholder="Hoặc gõ mã ở đây"
                autoComplete="off"
                autoFocus={scan.required}
                value={code}
                error={error}
                onChange={(e) => {
                  setCode(e.target.value);
                  setError(undefined);
                }}
              />
            </div>
            {/* đẩy nút xuống ngang ô nhập (chiều cao nhãn) */}
            <Button type="submit" className="mt-[1.625rem]">
              Xác nhận mã
            </Button>
          </form>
        </div>
      )}
    </section>
  );
}
