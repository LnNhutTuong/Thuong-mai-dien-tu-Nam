"use client";

import {
  CheckCircle2,
  Download,
  LayoutGrid,
  MoreHorizontal,
  PauseCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  Warehouse as WarehouseIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/DropdownMenu";
import { Skeleton } from "@/shared/ui/Skeleton";
import { useWarehouses } from "../hooks/useWarehouses";
import {
  WAREHOUSE_KIND_LABELS,
  WAREHOUSE_KINDS,
  type Warehouse,
  type WarehouseKind,
} from "../types";
import { BinsPanel } from "./BinsPanel";
import { WarehouseForm } from "./WarehouseForm";

export interface WarehousesViewProps {
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canExport: boolean;
}

type StatusFilter = "all" | "active" | "inactive";

function escapeCsvCell(value: string | number): string {
  const s = String(value);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function exportWarehousesCsv(rows: readonly Warehouse[]) {
  const header = ["Mã kho", "Tên kho", "Loại kho", "Số kệ", "Trạng thái", "Mô tả"];
  const lines = [
    header.map(escapeCsvCell).join(","),
    ...rows.map((w) =>
      [
        w.code,
        w.name,
        WAREHOUSE_KIND_LABELS[w.kind],
        w.binCount,
        w.isActive ? "Đang dùng" : "Ngưng",
        w.description,
      ]
        .map(escapeCsvCell)
        .join(","),
    ),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "danh-sach-kho.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export function WarehousesView({ canCreate, canUpdate, canDelete, canExport }: WarehousesViewProps) {
  const { warehouses, loading, error, reload, create, update, remove } = useWarehouses();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<WarehouseKind | "all">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Warehouse | null>(null);
  const [deleting, setDeleting] = useState<Warehouse | null>(null);
  const [deletingLoading, setDeletingLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (warehouses.length === 0) {
      setSelectedId(null);
      return;
    }
    if (selectedId === null || !warehouses.some((w) => w.id === selectedId)) {
      setSelectedId(warehouses[0].id);
    }
  }, [warehouses, selectedId]);

  const filteredWarehouses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return warehouses.filter((w) => {
      if (kindFilter !== "all" && w.kind !== kindFilter) return false;
      if (statusFilter === "active" && !w.isActive) return false;
      if (statusFilter === "inactive" && w.isActive) return false;
      if (q && !w.code.toLowerCase().includes(q) && !w.name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [warehouses, search, kindFilter, statusFilter]);

  const stats = useMemo(() => {
    const active = warehouses.filter((w) => w.isActive).length;
    const inactive = warehouses.length - active;
    const totalBins = warehouses.reduce((sum, w) => sum + w.binCount, 0);
    const rawCount = warehouses.filter((w) => w.kind === "raw_material").length;
    const otherCount = warehouses.length - rawCount;
    return { active, inactive, totalBins, rawCount, otherCount };
  }, [warehouses]);

  const selected = warehouses.find((w) => w.id === selectedId) ?? null;
  const handleBinsChanged = useCallback(() => void reload(), [reload]);

  async function handleConfirmDelete() {
    if (!deleting) return;
    setDeletingLoading(true);
    const result = await remove(deleting.id);
    setDeletingLoading(false);
    setActionError(result.ok ? null : result.error);
    setDeleting(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Kho & vị trí kệ</h1>
          <p className="mt-1 text-sm text-slate-500">
            Quản lý danh sách kho bãi và sơ đồ vị trí kệ lưu trữ nguyên vật liệu, thành phẩm
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {canExport && (
            <Button
              variant="tonal"
              onClick={() => exportWarehousesCsv(filteredWarehouses)}
              disabled={filteredWarehouses.length === 0}
            >
              <Download className="h-4 w-4" />
              Xuất Excel
            </Button>
          )}
          {canCreate && (
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Thêm kho
            </Button>
          )}
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="admin-metrics grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500">
            <span>Tổng số kho</span>
            <WarehouseIcon className="h-4 w-4 text-slate-400" />
          </div>
          {loading && warehouses.length === 0 ? (
            <div className="mt-2 space-y-2">
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3.5 w-36" />
            </div>
          ) : (
            <>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-slate-900">{warehouses.length}</span>
                <span className="text-xs text-slate-500">kho</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                {stats.rawCount} kho nguyên liệu, {stats.otherCount} kho khác
              </p>
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500">
            <span>Kho đang dùng</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          {loading && warehouses.length === 0 ? (
            <div className="mt-2 space-y-2">
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3.5 w-32" />
            </div>
          ) : (
            <>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-slate-900">{stats.active}</span>
                <span className="text-xs text-slate-500">kho</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">Đang hoạt động lưu trữ</p>
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500">
            <span>Kho ngưng</span>
            <PauseCircle className="h-4 w-4 text-slate-400" />
          </div>
          {loading && warehouses.length === 0 ? (
            <div className="mt-2 space-y-2">
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3.5 w-28" />
            </div>
          ) : (
            <>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-slate-900">{stats.inactive}</span>
                <span className="text-xs text-slate-500">kho</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">Tạm ngưng sử dụng</p>
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500">
            <span>Tổng vị trí kệ</span>
            <LayoutGrid className="h-4 w-4 text-slate-400" />
          </div>
          {loading && warehouses.length === 0 ? (
            <div className="mt-2 space-y-2">
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3.5 w-36" />
            </div>
          ) : (
            <>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-slate-900">{stats.totalBins}</span>
                <span className="text-xs text-slate-500">kệ</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                Trên tổng số {warehouses.length} kho hiện có
              </p>
            </>
          )}
        </div>
      </div>

      {error && <Alert message={error} />}
      {actionError && <Alert message={actionError} />}

      {/* 2-Column Main Content */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* Left: Danh sách kho */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm xl:col-span-7">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Danh sách kho</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Chọn một dòng kho để xem và quản lý vị trí kệ tương ứng
              </p>
            </div>
            <Badge variant="default" className="rounded-md px-2 py-0.5">
              {filteredWarehouses.length} kho
            </Badge>
          </div>

          <div className="space-y-3 p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-0 basis-full sm:min-w-[200px] sm:flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm theo mã kho hoặc tên kho..."
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>
              <select
                value={kindFilter}
                onChange={(e) => setKindFilter(e.target.value as WarehouseKind | "all")}
                aria-label="Lọc theo loại kho"
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              >
                <option value="all">Tất cả loại kho</option>
                {WAREHOUSE_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {WAREHOUSE_KIND_LABELS[kind]}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                aria-label="Lọc theo trạng thái"
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              >
                <option value="all">Mọi trạng thái</option>
                <option value="active">Đang dùng</option>
                <option value="inactive">Ngưng</option>
              </select>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-100 md:min-h-[300px]">
              <table className="admin-list w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Mã kho</th>
                    <th className="px-3 py-2.5">Tên kho</th>
                    <th className="px-3 py-2.5">Loại kho</th>
                    <th className="px-3 py-2.5 text-center">Số kệ</th>
                    <th className="px-3 py-2.5">Trạng thái</th>
                    {(canUpdate || canDelete) && <th className="w-10 px-3 py-2.5 text-right" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <tr key={i} className="admin-loading">
                        <td className="px-3 py-3"><Skeleton className="h-4 w-16" /></td>
                        <td className="px-3 py-3"><Skeleton className="h-4 w-32" /></td>
                        <td className="px-3 py-3"><Skeleton className="h-5 w-24 rounded-md" /></td>
                        <td className="px-3 py-3 text-center"><Skeleton className="mx-auto h-4 w-6" /></td>
                        <td className="px-3 py-3"><Skeleton className="h-5 w-20 rounded-full" /></td>
                        {(canUpdate || canDelete) && (
                          <td className="px-3 py-3 text-right"><Skeleton className="ml-auto h-6 w-6" /></td>
                        )}
                      </tr>
                    ))
                  ) : filteredWarehouses.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canUpdate || canDelete ? 6 : 5}
                        className="px-3 py-10 text-center text-sm text-slate-400"
                      >
                        {warehouses.length === 0
                          ? "Chưa có kho nào."
                          : "Không tìm thấy kho phù hợp bộ lọc."}
                      </td>
                    </tr>
                  ) : (
                    filteredWarehouses.map((w) => {
                      const isSelected = w.id === selectedId;
                      return (
                        <tr
                          key={w.id}
                          onClick={() => setSelectedId(w.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-emerald-50/70 hover:bg-emerald-50"
                              : "hover:bg-slate-50/80"
                          }`}
                        >
                          <td
                            data-label="Mã kho"
                            className={`whitespace-nowrap px-3 py-3 text-sm font-semibold tabular-nums ${
                              isSelected
                                ? "border-l-2 border-l-brand text-brand-dark"
                                : "text-slate-900"
                            }`}
                          >
                            {w.code}
                          </td>
                          <td data-label="Tên kho" className="px-3 py-3 font-medium text-slate-900">{w.name}</td>
                          <td data-label="Loại kho" className="whitespace-nowrap px-3 py-3">
                            <Badge variant="default" className="rounded-md font-normal">
                              {WAREHOUSE_KIND_LABELS[w.kind]}
                            </Badge>
                          </td>
                          <td data-label="Số kệ" className="px-3 py-3 text-center text-slate-700">{w.binCount}</td>
                          <td data-label="Trạng thái" className="whitespace-nowrap px-3 py-3">
                            <Badge variant={w.isActive ? "success" : "muted"}>
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  w.isActive ? "bg-emerald-500" : "bg-slate-400"
                                }`}
                              />
                              {w.isActive ? "Đang dùng" : "Ngưng"}
                            </Badge>
                          </td>
                          {(canUpdate || canDelete) && (
                            <td
                              data-actions=""
                              className="px-3 py-3 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <button
                                    type="button"
                                    aria-label={`Thao tác kho ${w.code}`}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-400 bg-slate-100 text-slate-800 shadow-sm transition-colors hover:bg-slate-200"
                                  >
                                    <MoreHorizontal className="h-4 w-4" />
                                  </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-36">
                                  {canUpdate && (
                                    <DropdownMenuItem
                                      onClick={() => {
                                        setEditing(w);
                                        setFormOpen(true);
                                      }}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                      <span>Sửa kho</span>
                                    </DropdownMenuItem>
                                  )}
                                  {canDelete && (
                                    <DropdownMenuItem
                                      onClick={() => setDeleting(w)}
                                      className="text-red-600 focus:bg-red-50 focus:text-red-700"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      <span>Xóa kho</span>
                                    </DropdownMenuItem>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
              <span>
                Hiển thị {filteredWarehouses.length} / {warehouses.length} kho
              </span>
              <span>Nhấp vào dòng để xem sơ đồ kệ</span>
            </div>
          </div>
        </section>

        {/* Right: Vị trí kệ */}
        <div className="xl:col-span-5">
          {loading && warehouses.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
              <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                <div className="space-y-2">
                  <Skeleton className="h-5 w-44" />
                  <Skeleton className="h-3.5 w-32" />
                </div>
                <Skeleton className="h-8 w-24 rounded-lg" />
              </div>
              <Skeleton className="h-9 w-full rounded-lg" />
              <div className="space-y-2.5 pt-1">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-9 w-full" />
                ))}
              </div>
            </div>
          ) : selected ? (
            <BinsPanel
              key={selected.id}
              warehouse={selected}
              canCreate={canCreate}
              canUpdate={canUpdate}
              canDelete={canDelete}
              onChanged={handleBinsChanged}
            />
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-400">
              Chọn một kho bên trái để xem danh sách vị trí kệ.
            </div>
          )}
        </div>
      </div>

      {formOpen && (
        <WarehouseForm
          editing={editing}
          existingWarehouses={warehouses}
          onSubmit={(input) => (editing ? update(editing.id, input) : create(input))}
          onClose={() => setFormOpen(false)}
        />
      )}

      <ConfirmDialog
        cancelVariant="neutral"
        open={deleting !== null}
        title="Xác nhận xóa kho"
        description={
          deleting
            ? `Bạn có chắc muốn xóa kho ${deleting.code} (${deleting.name})? Hành động này không thể hoàn tác.`
            : ""
        }
        loading={deletingLoading}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
