"use client";

import { MoreHorizontal, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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
import { nextBinCode } from "../codeGenerator";
import { useBins } from "../hooks/useBins";
import type { Bin, Warehouse } from "../types";
import { BinForm } from "./BinForm";

const PAGE_SIZE = 10;

export interface BinsPanelProps {
  warehouse: Warehouse;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  onChanged: () => void;
}

export function BinsPanel({ warehouse, canCreate, canUpdate, canDelete, onChanged }: BinsPanelProps) {
  const { bins, loading, error, create, update, remove } = useBins(warehouse.id, onChanged);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Bin | null>(null);
  const [deleting, setDeleting] = useState<Bin | null>(null);
  const [deletingLoading, setDeletingLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const filteredBins = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bins;
    return bins.filter(
      (b) => b.code.toLowerCase().includes(q) || b.description.toLowerCase().includes(q),
    );
  }, [bins, search]);

  const totalPages = Math.max(1, Math.ceil(filteredBins.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [search, warehouse.id]);

  const paginatedBins = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredBins.slice(start, start + PAGE_SIZE);
  }, [filteredBins, currentPage]);

  const activeCount = useMemo(() => bins.filter((b) => b.isActive).length, [bins]);
  const inactiveCount = bins.length - activeCount;

  async function handleConfirmDelete() {
    if (!deleting) return;
    setDeletingLoading(true);
    const result = await remove(deleting.id);
    setDeletingLoading(false);
    setActionError(result.ok ? null : result.error);
    setDeleting(null);
  }

  return (
    <section className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="break-words text-base font-semibold text-slate-900">
              Vị trí kệ — {warehouse.name}
            </h2>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
              {warehouse.code}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {loading ? (
              <Skeleton className="h-3.5 w-36" />
            ) : (
              `${bins.length} kệ • ${activeCount} đang dùng, ${inactiveCount} ngưng`
            )}
          </div>
        </div>
        {canCreate && (
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm kệ
          </Button>
        )}
      </div>

      <div className="space-y-3 p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm nhanh mã kệ hoặc mô tả vị trí..."
            className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
        </div>

        {error && <Alert message={error} />}
        {actionError && <Alert message={actionError} />}

        <div className="overflow-x-auto rounded-lg border border-slate-100 md:min-h-[300px]">
          <table className="admin-list w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Mã kệ</th>
                <th className="px-3 py-2.5">Mô tả vị trí</th>
                <th className="px-3 py-2.5">Trạng thái</th>
                {(canUpdate || canDelete) && <th className="w-10 px-3 py-2.5 text-right" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="admin-loading">
                    <td className="px-3 py-3"><Skeleton className="h-4 w-16" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-4 w-36" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-5 w-20 rounded-full" /></td>
                    {(canUpdate || canDelete) && (
                      <td className="px-3 py-3 text-right"><Skeleton className="ml-auto h-6 w-6" /></td>
                    )}
                  </tr>
                ))
              ) : paginatedBins.length === 0 ? (
                <tr>
                  <td
                    colSpan={canUpdate || canDelete ? 4 : 3}
                    className="px-3 py-8 text-center text-sm text-slate-400"
                  >
                    {search.trim()
                      ? "Không tìm thấy vị trí kệ phù hợp."
                      : "Kho này chưa có vị trí kệ nào."}
                  </td>
                </tr>
              ) : (
                paginatedBins.map((b) => (
                  <tr key={b.id} className="transition-colors hover:bg-slate-50/80">
                    <td data-label="Mã kệ" className="whitespace-nowrap px-3 py-3 text-sm font-medium tabular-nums text-slate-900">
                      {b.code}
                    </td>
                    <td data-label="Mô tả vị trí" className="px-3 py-3 text-sm text-slate-600">{b.description || "—"}</td>
                    <td data-label="Trạng thái" className="whitespace-nowrap px-3 py-2.5">
                      <Badge variant={b.isActive ? "success" : "muted"}>
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            b.isActive ? "bg-emerald-500" : "bg-slate-400"
                          }`}
                        />
                        {b.isActive ? "Đang dùng" : "Ngưng"}
                      </Badge>
                    </td>
                    {(canUpdate || canDelete) && (
                      <td data-actions="" className="px-3 py-2.5 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              aria-label={`Thao tác kệ ${b.code}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-400 bg-slate-100 text-slate-800 shadow-sm transition-colors hover:bg-slate-200"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-36">
                            {canUpdate && (
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditing(b);
                                  setFormOpen(true);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                <span>Sửa kệ</span>
                              </DropdownMenuItem>
                            )}
                            {canDelete && (
                              <DropdownMenuItem
                                onClick={() => setDeleting(b)}
                                className="text-red-600 focus:bg-red-50 focus:text-red-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Xóa kệ</span>
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
          <span>
            Hiển thị {paginatedBins.length} / {filteredBins.length} vị trí kệ
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="neutral"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Trước
            </Button>
            <Button
              variant="neutral"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Sau
            </Button>
          </div>
        </div>
      </div>

      {formOpen && (
        <BinForm
          editing={editing}
          suggestedCode={editing ? undefined : nextBinCode(bins)}
          onSubmit={(input) => (editing ? update(editing.id, input) : create(input))}
          onClose={() => setFormOpen(false)}
        />
      )}

      <ConfirmDialog
        cancelVariant="neutral"
        open={deleting !== null}
        title="Xác nhận xóa vị trí kệ"
        description={
          deleting
            ? `Bạn có chắc muốn xóa kệ ${deleting.code}? Hành động này không thể hoàn tác.`
            : ""
        }
        loading={deletingLoading}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
}
