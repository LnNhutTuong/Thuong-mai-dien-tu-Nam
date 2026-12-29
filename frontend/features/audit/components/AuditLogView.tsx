"use client";

import { ShieldAlert, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { DataTable, type Column } from "@/shared/ui/DataTable";
import { SelectField } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import { formatTime } from "../format";
import { useAuditLogs } from "../hooks/useAuditLogs";
import type { AuditItem } from "../types";
import { AuditDetailModal } from "./AuditDetailModal";

const COLUMNS: Column<AuditItem>[] = [
  { key: "time", header: "Thời gian", render: (r) => <span className="whitespace-nowrap">{formatTime(r.createdAt)}</span> },
  {
    key: "who",
    header: "Người làm",
    render: (r) => (
      <div>
        <p className="font-medium text-slate-900">{r.userName ?? "Hệ thống"}</p>
        {r.userEmail && <p className="text-xs text-slate-500">{r.userEmail}</p>}
      </div>
    ),
  },
  { key: "action", header: "Hành động", render: (r) => r.actionLabel },
  {
    key: "entity",
    header: "Đối tượng",
    render: (r) => (
      <span>
        {r.entityLabel}
        {r.entityId && <span className="ml-1 text-xs text-slate-500">#{r.entityId}</span>}
      </span>
    ),
  },
  { key: "ip", header: "IP", render: (r) => <span className="font-mono text-xs">{r.ip ?? "—"}</span> },
];

export function AuditLogView() {
  const { query, data, options, error, check, checking, filter, reset, verify } = useAuditLogs();
  const [selected, setSelected] = useState<AuditItem | null>(null);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const filtered = Boolean(query.dateFrom || query.dateTo || query.userId || query.action);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Nhật ký thao tác</h1>
          <p className="mt-1 text-sm text-slate-500">Chỉ xem. Không sửa hay xóa được.</p>
        </div>
        <Button variant="tonal" disabled={checking} onClick={() => void verify()}>
          <ShieldCheck className="h-4 w-4" />
          {checking ? "Đang kiểm tra..." : "Kiểm tra toàn vẹn"}
        </Button>
      </div>

      {check && (
        <div
          role="status"
          className={cn(
            "flex items-start gap-2 rounded-lg border px-4 py-3 text-sm",
            check.ok ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-red-300 bg-red-50 text-red-800",
          )}
        >
          {check.ok ? <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /> : <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />}
          <p>
            {check.ok
              ? `Chuỗi nhật ký còn nguyên: đã kiểm tra ${check.checked} dòng lúc ${formatTime(check.checkedAt)}.`
              : `Dòng số ${check.brokenId} không khớp chuỗi băm: nhật ký đã bị can thiệp ngoài ứng dụng.`}
          </p>
        </div>
      )}
      {error && <Alert message={error} />}

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-40">
            <TextField label="Từ ngày" type="date" max={query.dateTo || undefined} value={query.dateFrom} onChange={(e) => filter({ dateFrom: e.target.value })} />
          </div>
          <div className="w-full sm:w-40">
            <TextField label="Đến ngày" type="date" min={query.dateFrom || undefined} value={query.dateTo} onChange={(e) => filter({ dateTo: e.target.value })} />
          </div>
          <div className="w-full sm:w-52">
            <SelectField
              label="Người làm"
              value={query.userId}
              onChange={(e) => filter({ userId: e.target.value })}
              options={[{ value: "", label: "Tất cả" }, ...options.actors.map((a) => ({ value: String(a.id), label: a.name }))]}
            />
          </div>
          <div className="w-full sm:w-52">
            <SelectField
              label="Hành động"
              value={query.action}
              onChange={(e) => filter({ action: e.target.value })}
              options={[{ value: "", label: "Tất cả" }, ...options.actions.map((a) => ({ value: a.code, label: a.label }))]}
            />
          </div>
          {filtered && (
            <Button variant="neutral" onClick={reset}>Bỏ lọc</Button>
          )}
        </div>

        <DataTable
          columns={COLUMNS}
          rows={data?.items ?? []}
          rowKey={(r) => r.id}
          loading={!data && !error}
          emptyText={filtered ? "Không có dòng nào khớp bộ lọc." : "Chưa có thao tác nào."}
          actions={(r) => (
            <Button size="sm" variant="neutral" onClick={() => setSelected(r)}>Xem</Button>
          )}
        />

        {data && data.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
            <p>{`${data.total} dòng, trang ${data.page}/${pages}`}</p>
            <div className="flex gap-2">
              <Button size="sm" variant="neutral" disabled={query.page <= 1} onClick={() => filter({ page: query.page - 1 })}>
                Mới hơn
              </Button>
              <Button size="sm" variant="neutral" disabled={query.page >= pages} onClick={() => filter({ page: query.page + 1 })}>
                Cũ hơn
              </Button>
            </div>
          </div>
        )}
      </div>

      {selected && <AuditDetailModal item={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
