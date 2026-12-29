"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { DataTable } from "@/shared/ui/DataTable";
import { TextField } from "@/shared/ui/TextField";
import { useRecords } from "../hooks/useRecords";
import { addDays, clock, dayLabel, duration, todayVn } from "../time";
import { METHOD_LABELS, SHIFT_LABELS, type AttendanceRecord, type PunchMethod } from "../types";
import { RecordBadges } from "./RecordBadges";
import { RecordModal } from "./RecordModal";

export interface RecordsPanelProps {
  canManage: boolean;
}

function punchNote(method: PunchMethod | null, distance: number | null): string {
  if (!method) return "";
  return distance === null ? METHOD_LABELS[method] : `${METHOD_LABELS[method]}, cách ${distance} m`;
}

export function RecordsPanel({ canManage }: RecordsPanelProps) {
  const today = todayVn();
  const [from, setFrom] = useState(() => addDays(today, -6));
  const [to, setTo] = useState(today);
  const [search, setSearch] = useState("");
  // undefined = đang đóng, null = nhập mới
  const [editing, setEditing] = useState<AttendanceRecord | null | undefined>(undefined);
  const { records, loading, error, save } = useRecords(from, to);
  const query = search.trim().toLocaleLowerCase("vi");
  const rows = records.filter(
    (r) => !query || `${r.employeeCode} ${r.employeeName}`.toLocaleLowerCase("vi").includes(query),
  );

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid w-full grid-cols-1 items-end gap-3 sm:flex sm:w-auto sm:flex-wrap">
          <TextField label="Từ ngày" type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
          <TextField label="Đến ngày" type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
          <TextField label="Tìm nhân viên" placeholder="Mã hoặc tên" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {canManage && (
          <Button onClick={() => setEditing(null)}>
            <Plus className="h-4 w-4" />
            Nhập công thủ công
          </Button>
        )}
      </div>

      {error && <Alert message={error} />}

      <DataTable<AttendanceRecord>
        loading={loading}
        rows={rows}
        rowKey={(r) => r.id}
        emptyText="Không có lần chấm công nào trong khoảng này."
        columns={[
          { key: "day", header: "Ngày", render: (r) => dayLabel(r.workDate) },
          {
            key: "employee",
            header: "Nhân viên",
            render: (r) => (
              <div>
                <p className="font-medium text-slate-900">{r.employeeName}</p>
                <p className="font-mono text-xs text-slate-500">{r.employeeCode}</p>
              </div>
            ),
          },
          { key: "shift", header: "Ca", render: (r) => (r.shiftCode ? SHIFT_LABELS[r.shiftCode] : "—") },
          {
            key: "in",
            header: "Vào",
            render: (r) => (
              <div>
                <p className="tabular-nums">{clock(r.checkInAt)}</p>
                <p className="text-xs text-slate-500">{punchNote(r.checkInMethod, r.checkInDistanceM)}</p>
              </div>
            ),
          },
          {
            key: "out",
            header: "Ra",
            render: (r) => (
              <div>
                <p className="tabular-nums">{r.checkOutAt ? clock(r.checkOutAt) : "—"}</p>
                <p className="text-xs text-slate-500">{punchNote(r.checkOutMethod, r.checkOutDistanceM)}</p>
              </div>
            ),
          },
          {
            key: "total",
            header: "Thời gian làm",
            render: (r) => (r.checkOutAt ? duration(r.checkInAt, r.checkOutAt) : "—"),
          },
          {
            key: "status",
            header: "Ghi chú",
            render: (r) => (
              <div className="space-y-1">
                <RecordBadges record={r} />
                {r.note && <p className="text-xs text-slate-500">{r.note}</p>}
              </div>
            ),
          },
        ]}
        actions={
          canManage
            ? (r) => (
                <Button variant="neutral" size="sm" onClick={() => setEditing(r)}>
                  Sửa
                </Button>
              )
            : undefined
        }
      />

      {editing !== undefined && (
        <RecordModal
          record={editing}
          onSubmit={(input) => save(editing?.id ?? null, input)}
          onClose={() => setEditing(undefined)}
        />
      )}
    </div>
  );
}
