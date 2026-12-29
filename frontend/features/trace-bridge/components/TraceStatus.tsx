import { AlertCircle, CheckCircle2, Clock, RefreshCw, Send, XCircle, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/shared/ui/Button";
import { formatDateTime } from "../format";
import type { NbcStatus, TraceBatch } from "../types";

interface Look {
  label: string;
  icon: LucideIcon;
  tone: string;
}

function Chip({ look }: { look: Look }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium", look.tone)}>
      <look.icon className="h-3.5 w-3.5" aria-hidden />
      {look.label}
    </span>
  );
}

function TestRun() {
  return (
    <span className="ml-1.5 rounded border border-dashed border-slate-400 px-1.5 py-0.5 text-[11px] text-slate-600">
      giả lập
    </span>
  );
}

const SEND_LOOKS: Record<TraceBatch["state"], Look> = {
  not_sent: { label: "Chưa gửi", icon: Send, tone: "border-slate-300 bg-slate-50 text-slate-700" },
  failed: { label: "Gửi lỗi", icon: AlertCircle, tone: "border-red-300 bg-red-50 text-red-700" },
  sent: { label: "Đã gửi", icon: CheckCircle2, tone: "border-emerald-300 bg-emerald-50 text-emerald-800" },
  outdated: { label: "Cần gửi lại", icon: RefreshCw, tone: "border-amber-400 bg-amber-50 text-amber-800" },
};

export function SendStatus({ batch, configured }: { batch: TraceBatch; configured: boolean }) {
  return (
    <div className="max-w-[16rem]">
      <Chip look={SEND_LOOKS[batch.state]} />
      {batch.simulated && batch.sentAt && <TestRun />}
      {batch.sentAt && (
        <p className="mt-1 text-xs text-slate-500">
          {formatDateTime(batch.sentAt)}
          {batch.sentByName && ` bởi ${batch.sentByName}`}
        </p>
      )}
      {batch.state === "outdated" && (
        <p className="mt-0.5 text-xs text-amber-700">
          {configured && batch.simulated ? "Lần trước chỉ giả lập, Dự án 3 chưa nhận" : "Lô đã thay đổi sau khi gửi"}
        </p>
      )}
      {batch.error && <p className="mt-0.5 text-xs text-red-700">{batch.error}</p>}
      {batch.blocker && <p className="mt-0.5 text-xs text-slate-600">Chưa gửi được: {batch.blocker}</p>}
    </div>
  );
}

const NBC_LOOKS: Record<NbcStatus, Look> = {
  pending: { label: "Chờ duyệt", icon: Clock, tone: "border-sky-300 bg-sky-50 text-sky-800" },
  synced: { label: "Đã đồng bộ", icon: CheckCircle2, tone: "border-emerald-300 bg-emerald-50 text-emerald-800" },
  rejected: { label: "Bị từ chối", icon: XCircle, tone: "border-red-300 bg-red-50 text-red-700" },
};

export interface NbcCellProps {
  batch: TraceBatch;
  canSimulate: boolean;
  busy: boolean;
  onSimulate: (status: NbcStatus) => void;
}

export function NbcCell({ batch, canSimulate, busy, onSimulate }: NbcCellProps) {
  return (
    <div className="max-w-[16rem]">
      {batch.nbcStatus ? (
        <>
          <Chip look={NBC_LOOKS[batch.nbcStatus]} />
          {batch.simulated && <TestRun />}
          {batch.nbcReceiptId && <p className="mt-1 break-all text-xs text-slate-600">Mã biên nhận: {batch.nbcReceiptId}</p>}
          {batch.nbcMessage && <p className="mt-0.5 text-xs text-slate-600">{batch.nbcMessage}</p>}
        </>
      ) : (
        <span className="text-xs text-slate-400">Chưa có phản hồi</span>
      )}
      {canSimulate && batch.simulated && batch.sentAt && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <Button size="sm" variant="neutral" disabled={busy} onClick={() => onSimulate("synced")}>
            Giả lập duyệt
          </Button>
          <Button size="sm" variant="neutral" disabled={busy} onClick={() => onSimulate("rejected")}>
            Giả lập từ chối
          </Button>
        </div>
      )}
    </div>
  );
}
