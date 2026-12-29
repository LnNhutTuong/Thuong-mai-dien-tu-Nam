"use client";

import { Siren, UserX } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { DataTable, type Column } from "@/shared/ui/DataTable";
import { formatDuration, formatTime, levelOf } from "../format";
import { useFarmTasks } from "../hooks/useFarmTasks";
import { STATUS_LABELS, type FarmTask, type TaskState } from "../types";
import { ActiveTaskList } from "./ActiveTaskList";
import { AssignTaskModal } from "./AssignTaskModal";
import { CloseTaskModal, type CloseMode } from "./CloseTaskModal";
import { ALERT_ICONS, LEVELS, LEVEL_ORDER } from "./levelStyle";
import { SimulateAlertModal } from "./SimulateAlertModal";
import { Assignee, TaskTitle } from "./TaskParts";

type Dialog =
  | { kind: "assign"; task: FarmTask }
  | { kind: "close"; task: FarmTask; mode: CloseMode }
  | { kind: "simulate" }
  | null;

function Result({ task }: { task: FarmTask }) {
  if (task.status !== "done" || !task.closedAt) return <span className="text-slate-400">—</span>;
  const late = new Date(task.closedAt).getTime() - new Date(task.dueAt).getTime();
  return (
    <>
      <p className={late > 0 ? "font-medium text-red-700" : "text-emerald-700"}>
        {late > 0 ? `Trễ ${formatDuration(late)}` : "Đúng hạn"}
      </p>
      <p className="text-xs text-slate-500">Xong {formatTime(task.closedAt)}</p>
    </>
  );
}

const historyColumns: Column<FarmTask>[] = [
  {
    key: "work",
    header: "Việc",
    render: (t) => {
      const Icon = ALERT_ICONS[t.alertType];
      return (
        <div className="flex items-start gap-3">
          <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden />
          <div>
            <TaskTitle task={t} />
          </div>
        </div>
      );
    },
  },
  { key: "assignee", header: "Người làm", render: (t) => <Assignee name={t.assigneeName} /> },
  { key: "result", header: "So với hạn", render: (t) => <Result task={t} /> },
  {
    key: "status",
    header: "Trạng thái",
    render: (t) => (
      <>
        <Badge variant={t.status === "done" ? "success" : "default"}>{STATUS_LABELS[t.status]}</Badge>
        {t.resultNote && <p className="mt-1 max-w-[16rem] text-xs text-slate-500">{t.resultNote}</p>}
      </>
    ),
  },
];

export function FarmTasksView() {
  const [state, setState] = useState<TaskState>("active");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [starting, setStarting] = useState<number | null>(null);
  const { list, canManage, canSimulate, canClaim, myEmployeeId, error, ...actions } = useFarmTasks(state);
  const items = list?.items ?? [];
  const now = Date.now();
  const levels = items.map((t) => levelOf(t.dueAt, t.severity === "urgent", now));
  const unassigned = items.filter((t) => t.assigneeId === null).length;

  async function handleStart(id: number) {
    setStarting(id);
    await actions.start(id);
    setStarting(null);
  }

  const rowActions = (t: FarmTask) => {
    const mine = myEmployeeId !== null && t.assigneeId === myEmployeeId;
    const canStart = t.status === "open" && myEmployeeId !== null && (mine || (canClaim && t.assigneeId === null));
    return (
      <>
        {canStart && (
          <Button size="sm" disabled={starting === t.id} onClick={() => handleStart(t.id)}>
            Nhận việc
          </Button>
        )}
        {(mine || canManage) && (
          <Button size="sm" variant="tonal" onClick={() => setDialog({ kind: "close", task: t, mode: "complete" })}>
            Hoàn thành
          </Button>
        )}
        {canManage && (
          <>
            <Button size="sm" variant="neutral" onClick={() => setDialog({ kind: "assign", task: t })}>
              Giao
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: "close", task: t, mode: "cancel" })}>
              Hủy
            </Button>
          </>
        )}
      </>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Phiếu việc từ cảnh báo</h1>
          <p className="mt-1 text-sm text-slate-500">Cảnh báo IoT và camera AI được giao cho KTV đang trực</p>
        </div>
        {canManage && canSimulate && (
          <Button variant="secondary" onClick={() => setDialog({ kind: "simulate" })}>
            <Siren className="h-4 w-4" />
            Giả lập cảnh báo
          </Button>
        )}
      </div>

      {error && <Alert message={error} />}

      {state === "active" && list && (
        <dl className="grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
          {LEVEL_ORDER.map((level) => {
            const style = LEVELS[level];
            const count = levels.filter((l) => l === level).length;
            return (
              <div key={level} className={cn("rounded-lg border border-l-4 px-4 py-3", count ? style.card : "border-slate-200 bg-white")}>
                <dt className="flex items-center gap-1.5 text-xs text-slate-600">
                  <style.icon className="h-3.5 w-3.5" aria-hidden />
                  {style.label}
                </dt>
                <dd className={cn("text-2xl font-semibold tabular-nums", count ? style.text : "text-slate-400")}>{count}</dd>
              </div>
            );
          })}
          <div className={cn("rounded-lg border bg-white px-4 py-3", unassigned ? "border-dashed border-slate-500" : "border-slate-200")}>
            <dt className="flex items-center gap-1.5 text-xs text-slate-600">
              <UserX className="h-3.5 w-3.5" aria-hidden />
              Chưa có người
            </dt>
            <dd className={cn("text-2xl font-semibold tabular-nums", unassigned ? "text-slate-900" : "text-slate-400")}>{unassigned}</dd>
          </div>
        </dl>
      )}

      <div className="flex flex-wrap gap-2">
        {([["active", "Đang mở"], ["closed", "Đã đóng 30 ngày"]] as const).map(([id, label]) => (
          <Button key={id} variant={state === id ? "primary" : "secondary"} aria-pressed={state === id} onClick={() => setState(id)}>
            {label}
          </Button>
        ))}
      </div>

      {state === "active" && items.length > 0 ? (
        <ActiveTaskList tasks={items} now={now} actions={rowActions} />
      ) : (
        <DataTable
          columns={historyColumns}
          rows={state === "closed" ? items : []}
          rowKey={(t) => t.id}
          loading={!list && !error}
          emptyText={state === "active" ? "Không có việc nào đang chờ xử lý." : "Chưa có phiếu nào được đóng."}
        />
      )}

      {dialog?.kind === "assign" && (
        <AssignTaskModal task={dialog.task} onSubmit={(id) => actions.assign(dialog.task.id, id)} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "close" && (
        <CloseTaskModal
          task={dialog.task}
          mode={dialog.mode}
          onSubmit={(note) => actions[dialog.mode](dialog.task.id, note)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "simulate" && <SimulateAlertModal onSubmit={actions.simulate} onClose={() => setDialog(null)} />}
    </div>
  );
}
