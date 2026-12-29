"use client";

import { Check, ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { useSchedule } from "../hooks/useSchedule";
import { addDays, clock, dayLabel, mondayOf, todayVn } from "../time";
import { SHIFT_CODES, SHIFT_LABELS, type ShiftCode } from "../types";
import { AssignModal } from "./AssignModal";

export interface ScheduleGridProps {
  canManage: boolean;
}

export function ScheduleGrid({ canManage }: ScheduleGridProps) {
  const today = todayVn();
  const [monday, setMonday] = useState(() => mondayOf(today));
  const [assigning, setAssigning] = useState<{ day: string; shift: ShiftCode } | null>(null);
  const [removingId, setRemovingId] = useState<number | null>(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const { assignments, loading, error, assign, unassign } = useSchedule(monday);

  async function remove(id: number) {
    setRemovingId(id);
    await unassign(id);
    setRemovingId(null);
  }

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="neutral" size="sm" aria-label="Tuần trước" onClick={() => setMonday(addDays(monday, -7))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="neutral" size="sm" onClick={() => setMonday(mondayOf(today))}>
            Tuần này
          </Button>
          <Button variant="neutral" size="sm" aria-label="Tuần sau" onClick={() => setMonday(addDays(monday, 7))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <span className="text-sm font-medium text-slate-700">
            {dayLabel(monday)} – {dayLabel(days[6])}
          </span>
        </div>
        {canManage && (
          <Button onClick={() => setAssigning({ day: today, shift: "morning" })}>
            <Plus className="h-4 w-4" />
            Xếp ca
          </Button>
        )}
      </div>

      {error && <Alert message={error} />}
      {loading ? (
        <p className="text-sm text-slate-500">Đang tải...</p>
      ) : (
        <div className="overflow-x-auto" role="region" aria-label="Lịch theo ca và ngày" tabIndex={0}>
          <table className="w-full min-w-[56rem] table-fixed border-collapse text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 w-24 border border-slate-200 bg-slate-50 p-2 text-left font-medium text-slate-600">Ca</th>
                {days.map((day) => (
                  <th
                    key={day}
                    className={`border border-slate-200 p-2 font-medium ${
                      day === today ? "bg-emerald-50 text-emerald-800" : "bg-slate-50 text-slate-600"
                    }`}
                  >
                    {dayLabel(day)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SHIFT_CODES.map((shift) => (
                <tr key={shift}>
                  <th scope="row" className="sticky left-0 z-10 border border-slate-200 bg-white p-2 text-left align-top font-medium text-slate-800">
                    {SHIFT_LABELS[shift]}
                  </th>
                  {days.map((day) => (
                    <td key={day} className="border border-slate-200 p-1.5 align-top" data-cell={`${shift}-${day}`}>
                      <div className="space-y-1">
                        {assignments
                          .filter((a) => a.workDate === day && a.shiftCode === shift)
                          .map((a) => (
                            <div
                              key={a.id}
                              title={`${a.employeeCode} · ${clock(a.startAt)}–${clock(a.endAt)}`}
                              className={`flex items-start justify-between gap-1 rounded-md px-1.5 py-1 text-xs ${
                                a.attended ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              <span className="min-w-0 break-words">
                                {a.employeeName}
                                <span className="block text-[11px] opacity-70">
                                  {clock(a.startAt)}–{clock(a.endAt)}
                                </span>
                              </span>
                              {a.attended ? (
                                <Check className="h-3.5 w-3.5 shrink-0" aria-label="Đã chấm công" />
                              ) : (
                                canManage && (
                                  <button
                                    type="button"
                                    aria-label={`Bỏ ca của ${a.employeeName} ngày ${dayLabel(day)}`}
                                    disabled={removingId === a.id}
                                    onClick={() => void remove(a.id)}
                                    className="shrink-0 rounded p-0.5 text-slate-500 hover:bg-red-100 hover:text-red-700"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                )
                              )}
                            </div>
                          ))}
                        {canManage && (
                          <button
                            type="button"
                            aria-label={`Thêm người vào ${SHIFT_LABELS[shift]} ${dayLabel(day)}`}
                            onClick={() => setAssigning({ day, shift })}
                            className="flex w-full justify-center rounded-md border border-dashed border-slate-300 py-0.5 text-slate-400 hover:border-brand hover:text-brand"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {assigning && (
        <AssignModal
          day={assigning.day}
          shift={assigning.shift}
          onSubmit={assign}
          onClose={() => setAssigning(null)}
        />
      )}
    </div>
  );
}
