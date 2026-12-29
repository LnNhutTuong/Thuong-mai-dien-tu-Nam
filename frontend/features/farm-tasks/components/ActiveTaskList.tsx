import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Badge } from "@/shared/ui/Badge";
import { formatDuration, formatTime, levelOf } from "../format";
import { STATUS_LABELS, type FarmTask } from "../types";
import { ALERT_ICONS, LEVELS, LEVEL_ORDER, type LevelStyle } from "./levelStyle";
import { Assignee, TaskTitle } from "./TaskParts";

export interface ActiveTaskListProps {
  tasks: readonly FarmTask[];
  now: number;
  actions: (task: FarmTask) => ReactNode;
}

function TaskCard({ task, style, now, actions }: { task: FarmTask; style: LevelStyle; now: number; actions: ReactNode }) {
  const Icon = ALERT_ICONS[task.alertType];
  const PillIcon = style.icon;
  const left = new Date(task.dueAt).getTime() - now;
  return (
    <li className={cn("flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border border-l-4 px-4 py-3", style.card)}>
      <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-lg", style.tile)}>
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <TaskTitle task={task} />
      </div>
      <div className="sm:w-44">
        <p className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold", style.pill)}>
          <PillIcon className="h-3.5 w-3.5" aria-hidden />
          {left < 0 ? `Quá hạn ${formatDuration(left)}` : `Còn ${formatDuration(left)}`}
        </p>
        <p className="mt-1 text-xs text-slate-600">Hạn {formatTime(task.dueAt)}</p>
      </div>
      <div className="space-y-1 sm:w-36">
        <p>
          <Assignee name={task.assigneeName} />
        </p>
        <Badge variant={task.status === "in_progress" ? "brand" : "default"}>{STATUS_LABELS[task.status]}</Badge>
      </div>
      <div className="ml-auto flex flex-wrap justify-end gap-2 xl:w-72">{actions}</div>
    </li>
  );
}

/** Phiếu đang mở, chia nhóm theo hạn xử lý: việc gấp nhất nằm trên cùng. */
export function ActiveTaskList({ tasks, now, actions }: ActiveTaskListProps) {
  return (
    <div className="space-y-5">
      {LEVEL_ORDER.map((level) => {
        const style = LEVELS[level];
        const rows = tasks
          .filter((t) => levelOf(t.dueAt, t.severity === "urgent", now) === level)
          .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
        if (rows.length === 0) return null;
        return (
          <section key={level} aria-label={style.label}>
            <p className={cn("mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold", style.text)}>
              <style.icon className="h-4 w-4" aria-hidden />
              {style.label} ({rows.length})<span className="font-normal text-slate-500">{style.hint}</span>
            </p>
            <ul className="space-y-2">
              {rows.map((t) => (
                <TaskCard key={t.id} task={t} style={style} now={now} actions={actions(t)} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
