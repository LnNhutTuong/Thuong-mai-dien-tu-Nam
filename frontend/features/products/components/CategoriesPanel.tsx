"use client";

import { MoreHorizontal, Pencil, Search, Trash2 } from "lucide-react";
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
import type { ActionResult, Category, CategoryInput } from "../types";
import { CategoryForm } from "./CategoryForm";

const PAGE_SIZE = 10;
type StatusFilter = "all" | "active" | "inactive";

export interface CategoriesPanelProps {
  categories: readonly Category[];
  loading: boolean;
  error: string | null;
  canUpdate: boolean;
  canDelete: boolean;
  openCreateSignal: number;
  onCreateHandled: () => void;
  onCreate: (input: CategoryInput) => Promise<ActionResult>;
  onUpdate: (id: number, input: CategoryInput) => Promise<ActionResult>;
  onRemove: (id: number) => Promise<ActionResult>;
}

export function CategoriesPanel({
  categories,
  loading,
  error,
  canUpdate,
  canDelete,
  openCreateSignal,
  onCreateHandled,
  onCreate,
  onUpdate,
  onRemove,
}: CategoriesPanelProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [deletingLoading, setDeletingLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (openCreateSignal > 0) {
      setEditing(null);
      setFormOpen(true);
      onCreateHandled();
    }
  }, [openCreateSignal, onCreateHandled]);

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories.filter((c) => {
      if (statusFilter === "active" && !c.isActive) return false;
      if (statusFilter === "inactive" && c.isActive) return false;
      if (q && !c.code.toLowerCase().includes(q) && !c.name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [categories, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCategories.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  const paginatedCategories = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredCategories.slice(start, start + PAGE_SIZE);
  }, [filteredCategories, currentPage]);

  async function handleConfirmDelete() {
    if (!deleting) return;
    setDeletingLoading(true);
    const result = await onRemove(deleting.id);
    setDeletingLoading(false);
    setActionError(result.ok ? null : result.error);
    setDeleting(null);
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-0 basis-full sm:min-w-[220px] sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo mã hoặc tên danh mục..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Lọc theo trạng thái"
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang dùng</option>
            <option value="inactive">Ngưng</option>
          </select>
        </div>

        {error && <Alert message={error} />}
        {actionError && <Alert message={actionError} />}

        <div className="overflow-x-auto rounded-lg border border-slate-100 md:min-h-[300px]">
          <table className="admin-list w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Mã danh mục</th>
                <th className="px-3 py-2.5">Tên danh mục</th>
                <th className="px-3 py-2.5">Số hàng hóa</th>
                <th className="px-3 py-2.5">Trạng thái</th>
                {(canUpdate || canDelete) && (
                  <th className="px-3 py-2.5 text-right">Thao tác</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="admin-loading">
                    <td className="px-3 py-3"><Skeleton className="h-4 w-24" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-4 w-36" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-6 w-8 rounded-md" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-5 w-20 rounded-full" /></td>
                    {(canUpdate || canDelete) && (
                      <td className="px-3 py-3 text-right"><Skeleton className="ml-auto h-6 w-6" /></td>
                    )}
                  </tr>
                ))
              ) : paginatedCategories.length === 0 ? (
                <tr>
                  <td
                    colSpan={canUpdate || canDelete ? 5 : 4}
                    className="px-3 py-10 text-center text-sm text-slate-400"
                  >
                    {categories.length === 0
                      ? "Chưa có danh mục nào. Hãy tạo danh mục (ví dụ: Nguyên liệu, Bao bì, Nấm sấy lạnh) trước khi thêm hàng hóa."
                      : "Không tìm thấy danh mục phù hợp bộ lọc."}
                  </td>
                </tr>
              ) : (
                paginatedCategories.map((c) => (
                  <tr key={c.id} className="transition-colors hover:bg-slate-50/80">
                    <td data-label="Mã danh mục" className="whitespace-nowrap px-3 py-3 text-sm font-semibold tabular-nums text-slate-900">
                      {c.code}
                    </td>
                    <td data-label="Tên danh mục" className="px-3 py-3 font-medium text-slate-900">{c.name}</td>
                    <td data-label="Số hàng hóa" className="px-3 py-3">
                      <span className="inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-1.5 text-xs font-medium text-slate-700">
                        {c.productCount}
                      </span>
                    </td>
                    <td data-label="Trạng thái" className="whitespace-nowrap px-3 py-3">
                      <Badge variant={c.isActive ? "success" : "muted"}>
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            c.isActive ? "bg-emerald-500" : "bg-slate-400"
                          }`}
                        />
                        {c.isActive ? "Đang dùng" : "Ngưng"}
                      </Badge>
                    </td>
                    {(canUpdate || canDelete) && (
                      <td data-actions="" className="px-3 py-3 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              aria-label={`Thao tác danh mục ${c.code}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-400 bg-slate-100 text-slate-800 shadow-sm transition-colors hover:bg-slate-200"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-40">
                            {canUpdate && (
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditing(c);
                                  setFormOpen(true);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                <span>Sửa danh mục</span>
                              </DropdownMenuItem>
                            )}
                            {canDelete && (
                              <DropdownMenuItem
                                onClick={() => setDeleting(c)}
                                className="text-red-600 focus:bg-red-50 focus:text-red-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Xóa danh mục</span>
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
            Hiển thị {paginatedCategories.length} / {filteredCategories.length} danh mục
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
            <span className="inline-flex h-8 min-w-[2rem] items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700">
              {currentPage}
            </span>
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
        <CategoryForm
          editing={editing}
          onSubmit={(input) => (editing ? onUpdate(editing.id, input) : onCreate(input))}
          onClose={() => setFormOpen(false)}
        />
      )}

      <ConfirmDialog
        cancelVariant="neutral"
        open={deleting !== null}
        title="Xác nhận xóa danh mục"
        description={
          deleting
            ? `Bạn có chắc muốn xóa danh mục ${deleting.name} (${deleting.code})? Hành động này không thể hoàn tác.`
            : ""
        }
        loading={deletingLoading}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
}
