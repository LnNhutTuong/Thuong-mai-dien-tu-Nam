import { UserX, Zap } from "lucide-react";
import { formatReading } from "../format";
import { ALERT_LABELS, SOURCE_LABELS, type FarmTask } from "../types";

/** Tên cảnh báo, vị trí và dòng thông tin phụ. Dùng cho cả phiếu đang mở lẫn lịch sử. */
export function TaskTitle({ task }: { task: FarmTask }) {
  return (
    <>
      <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
        <span>
          {ALERT_LABELS[task.alertType]}
          {task.location && ` · ${task.location}`}
        </span>
        {task.severity === "urgent" && (
          <span className="inline-flex items-center gap-1 rounded bg-slate-900 px-1.5 py-0.5 text-xs font-medium text-white">
            <Zap className="h-3 w-3" />
            Khẩn
          </span>
        )}
      </p>
      <p className="text-xs text-slate-600">
        {[
          formatReading(task.value, task.unit),
          task.code,
          SOURCE_LABELS[task.source],
          task.occurrences > 1 ? `báo ${task.occurrences} lần` : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {task.message && <p className="text-xs text-slate-600">{task.message}</p>}
    </>
  );
}

export function Assignee({ name }: { name: string | null }) {
  if (name) return <span className="text-sm text-slate-900">{name}</span>;
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-500 px-2 py-0.5 text-xs font-medium text-slate-700">
      <UserX className="h-3.5 w-3.5" />
      Chưa có người
    </span>
  );
}
