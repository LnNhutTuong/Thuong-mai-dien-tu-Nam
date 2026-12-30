"use client";

import { FileCheck2, FileText, Printer } from "lucide-react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Skeleton } from "@/shared/ui/Skeleton";
import type { IssueNote } from "../types";

export interface IssueNotePanelProps {
  note: IssueNote | null;
  loadError: string | null;
  canCreate: boolean;
  /** Đã quét đủ mã lô (hoặc không bắt buộc quét). */
  scanDone: boolean;
  busy: boolean;
  onCreate: () => void;
  onPrint: () => void;
  onReload: () => void;
}

export function IssueNotePanel({
  note,
  loadError,
  canCreate,
  scanDone,
  busy,
  onCreate,
  onPrint,
  onReload,
}: IssueNotePanelProps) {
  if (!note) {
    return loadError ? (
      <div className="space-y-2">
        <Alert message={loadError} />
        <Button size="sm" variant="neutral" onClick={onReload}>
          Thử lại
        </Button>
      </div>
    ) : (
      <Skeleton className="h-14 w-full" />
    );
  }

  if (note.ready) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900">
        <div className="flex items-center gap-2">
          <FileCheck2 className="h-4 w-4" />
          <span>
            <strong>Phiếu xuất kho {note.noteNo}</strong> đã lập
            {note.issuedBy ? ` bởi ${note.issuedBy}` : ""}.
          </span>
        </div>
        <Button size="sm" variant="tonal" onClick={onPrint}>
          <Printer className="h-3.5 w-3.5" />
          In phiếu xuất kho
        </Button>
      </div>
    );
  }

  const stale = Boolean(note.issuedAt);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400 bg-amber-50 p-3 text-xs text-amber-900">
      <div className="flex items-center gap-2">
        <FileText className="h-4 w-4" />
        <span>
          {stale ? "Hàng trong đơn đã đổi, cần lập lại phiếu xuất kho." : "Chưa lập phiếu xuất kho."}{" "}
          {note.required && "Chưa có phiếu thì chưa xuất kho được."}
          {!scanDone && " Quét đủ mã lô rồi mới lập được."}
          {!canCreate && " Nhờ thủ kho hoặc người được sửa đơn lập phiếu."}
        </span>
      </div>
      {canCreate && (
        <Button size="sm" disabled={busy || !scanDone} onClick={onCreate}>
          {stale ? "Lập lại phiếu" : "Lập phiếu xuất kho"}
        </Button>
      )}
    </div>
  );
}
