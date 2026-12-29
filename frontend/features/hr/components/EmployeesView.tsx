"use client";

import { Plus, Search } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { DataTable } from "@/shared/ui/DataTable";
import { certificateTitle, currentCertificates, needsRenewal } from "../certificates";
import { useEmployees } from "../hooks/useEmployees";
import { POSITION_LABELS, STATUS_LABELS, type Employee, type Position } from "../types";
import { CertificateBadge } from "./CertificateBadge";
import { EmployeeDetailModal } from "./EmployeeDetailModal";
import { EmployeeFormModal } from "./EmployeeFormModal";

export interface EmployeesViewProps {
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

type Filter = "active" | "renewal" | "left" | "all";

const FILTERS: Record<Filter, { label: string; match: (e: Employee) => boolean }> = {
  active: { label: "Đang làm việc", match: (e) => e.isActive },
  renewal: { label: "Cần gia hạn chứng chỉ", match: (e) => e.isActive && needsRenewal(e.certificates) },
  left: { label: "Đã nghỉ", match: (e) => !e.isActive },
  all: { label: "Tất cả", match: () => true },
};

const selectClass =
  "h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15";

export function EmployeesView({ canCreate, canUpdate, canDelete }: EmployeesViewProps) {
  const { employees, loading, error, save, remove, saveCertificate, removeCertificate } = useEmployees();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("active");
  const [position, setPosition] = useState<Position | "all">("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // undefined = đang đóng form, null = thêm mới
  const [editing, setEditing] = useState<Employee | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<Employee | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const query = search.trim().toLocaleLowerCase("vi");
  const rows = employees.filter(
    (e) =>
      FILTERS[filter].match(e) &&
      (position === "all" || e.position === position) &&
      (!query || [e.code, e.fullName, e.phone ?? ""].some((v) => v.toLocaleLowerCase("vi").includes(query))),
  );
  const selected = employees.find((e) => e.id === selectedId) ?? null;

  async function confirmDelete() {
    if (!deleting) return;
    setDeletingBusy(true);
    const result = await remove(deleting.id);
    setDeletingBusy(false);
    setDeleting(null);
    if (result.ok) setSelectedId(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Nhân sự & chứng chỉ</h1>
          <p className="mt-1 text-sm text-slate-500">Hồ sơ nhân viên, thực tập sinh và chứng chỉ tập huấn</p>
        </div>
        {canCreate && (
          <Button onClick={() => setEditing(null)}>
            <Plus className="h-4 w-4" />
            Thêm nhân viên
          </Button>
        )}
      </div>

      {error && <Alert message={error} />}

      <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3 sm:gap-4">
        {(["active", "renewal", "left"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`rounded-xl border bg-white p-3 text-left sm:p-4 max-[419px]:flex max-[419px]:items-center max-[419px]:justify-between shadow-sm transition-colors hover:border-brand ${
              filter === key ? "border-brand" : "border-slate-200"
            }`}
          >
            <span className="text-xs font-medium text-slate-600">{FILTERS[key].label}</span>
            <span
              className={`block text-xl min-[420px]:mt-2 sm:text-2xl font-bold tabular-nums ${
                key === "renewal" ? "text-amber-700" : "text-slate-900"
              }`}
            >
              {employees.filter(FILTERS[key].match).length}
            </span>
          </button>
        ))}
      </div>

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative min-w-0 basis-full sm:min-w-[14rem] sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              aria-label="Tìm nhân viên"
              placeholder="Tìm theo mã, họ tên, số điện thoại"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${selectClass} w-full pl-9`}
            />
          </label>
          <select
            aria-label="Lọc theo chức danh"
            className={selectClass}
            value={position}
            onChange={(e) => setPosition(e.target.value as Position | "all")}
          >
            <option value="all">Mọi chức danh</option>
            {Object.entries(POSITION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label="Lọc theo tình trạng"
            className={selectClass}
            value={filter}
            onChange={(e) => setFilter(e.target.value as Filter)}
          >
            {Object.entries(FILTERS).map(([value, f]) => (
              <option key={value} value={value}>
                {f.label}
              </option>
            ))}
          </select>
        </div>

        <DataTable<Employee>
          loading={loading}
          rows={rows}
          rowKey={(e) => e.id}
          emptyText={employees.length === 0 ? "Chưa có hồ sơ nhân viên." : "Không có nhân viên phù hợp."}
          columns={[
            { key: "code", header: "Mã", render: (e) => <span className="font-mono text-xs">{e.code}</span> },
            {
              key: "name",
              header: "Họ tên",
              render: (e) => (
                <div>
                  <p className="font-medium text-slate-900">{e.fullName}</p>
                  <p className="text-xs text-slate-500">{e.phone ?? "Chưa có SĐT"}</p>
                </div>
              ),
            },
            { key: "position", header: "Chức danh", render: (e) => POSITION_LABELS[e.position] },
            {
              key: "certificates",
              header: "Chứng chỉ",
              render: (e) =>
                e.certificates.length === 0 ? (
                  <span className="text-slate-400">Chưa có</span>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {currentCertificates(e.certificates).map((c) => (
                      <CertificateBadge
                        key={c.id}
                        status={c.status}
                        label={
                          c.status === "valid"
                            ? certificateTitle(c)
                            : `${certificateTitle(c)}: ${STATUS_LABELS[c.status].toLocaleLowerCase("vi")}`
                        }
                      />
                    ))}
                  </div>
                ),
            },
            {
              key: "status",
              header: "Trạng thái",
              render: (e) => (
                <Badge variant={e.isActive ? "success" : "muted"}>{e.isActive ? "Đang làm" : "Đã nghỉ"}</Badge>
              ),
            },
          ]}
          actions={(e) => (
            <Button variant="neutral" size="sm" onClick={() => setSelectedId(e.id)}>
              Chi tiết
            </Button>
          )}
        />
      </div>

      {selected && (
        <EmployeeDetailModal
          key={selected.id}
          employee={selected}
          canCreate={canCreate}
          canUpdate={canUpdate}
          canDelete={canDelete}
          onEdit={() => setEditing(selected)}
          onDelete={() => setDeleting(selected)}
          onSaveCertificate={(certificateId, input) => saveCertificate(selected.id, certificateId, input)}
          onRemoveCertificate={removeCertificate}
          onClose={() => setSelectedId(null)}
        />
      )}
      {editing !== undefined && (
        <EmployeeFormModal
          employee={editing}
          onSubmit={(input) => save(editing?.id ?? null, input)}
          onClose={() => setEditing(undefined)}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={`Xóa hồ sơ ${deleting?.fullName ?? ""}?`}
        description="Chỉ xóa khi nhập nhầm, chứng chỉ sẽ mất theo. Nhân viên nghỉ việc thì ghi ngày nghỉ."
        cancelVariant="neutral"
        loading={deletingBusy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
