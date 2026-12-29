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
import { PRODUCT_TYPE_LABELS, type ActionResult, type Category, type Product, type ProductInput } from "../types";
import { ProductForm } from "./ProductForm";

const PAGE_SIZE = 10;
type StatusFilter = "all" | "active" | "inactive";

export interface ProductsPanelProps {
  products: readonly Product[];
  loading: boolean;
  error: string | null;
  categories: readonly Category[];
  canUpdate: boolean;
  canDelete: boolean;
  openCreateSignal: number;
  onCreateHandled: () => void;
  onCreate: (input: ProductInput) => Promise<ActionResult>;
  onUpdate: (id: number, input: ProductInput) => Promise<ActionResult>;
  onRemove: (id: number) => Promise<ActionResult>;
}

export function ProductsPanel({
  products,
  loading,
  error,
  categories,
  canUpdate,
  canDelete,
  openCreateSignal,
  onCreateHandled,
  onCreate,
  onUpdate,
  onRemove,
}: ProductsPanelProps) {
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [deletingLoading, setDeletingLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (openCreateSignal > 0) {
      setEditing(null);
      setFormOpen(true);
      onCreateHandled();
    }
  }, [openCreateSignal, onCreateHandled]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter && p.categoryId !== Number(categoryFilter)) return false;
      if (statusFilter === "active" && !p.isActive) return false;
      if (statusFilter === "inactive" && p.isActive) return false;
      if (
        q &&
        !p.sku.toLowerCase().includes(q) &&
        !p.name.toLowerCase().includes(q) &&
        !p.gtin.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [products, categoryFilter, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [categoryFilter, statusFilter, search]);

  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [filteredProducts, currentPage]);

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
              placeholder="Tìm theo mã SKU, tên hàng hóa hoặc GTIN..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Lọc theo danh mục"
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          >
            <option value="">Tất cả danh mục</option>
            {categories.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name}
              </option>
            ))}
          </select>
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
                <th className="px-3 py-2.5">SKU</th>
                <th className="px-3 py-2.5">Tên hàng hóa</th>
                <th className="px-3 py-2.5">Danh mục</th>
                <th className="px-3 py-2.5">Loại hàng</th>
                <th className="px-3 py-2.5">Đơn vị</th>
                <th className="px-3 py-2.5">Quy cách</th>
                <th className="px-3 py-2.5">Tồn tối thiểu</th>
                <th className="px-3 py-2.5">GTIN</th>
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
                    <td className="px-3 py-3"><Skeleton className="h-4 w-40" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-5 w-24 rounded-md" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-4 w-28" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-4 w-12" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-4 w-20" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-4 w-12" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-4 w-24" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-5 w-20 rounded-full" /></td>
                    {(canUpdate || canDelete) && (
                      <td className="px-3 py-3 text-right"><Skeleton className="ml-auto h-6 w-6" /></td>
                    )}
                  </tr>
                ))
              ) : paginatedProducts.length === 0 ? (
                <tr>
                  <td
                    colSpan={canUpdate || canDelete ? 10 : 9}
                    className="px-3 py-10 text-center text-sm text-slate-400"
                  >
                    {products.length === 0
                      ? "Chưa có hàng hóa nào."
                      : "Không tìm thấy hàng hóa phù hợp bộ lọc."}
                  </td>
                </tr>
              ) : (
                paginatedProducts.map((p) => (
                  <tr key={p.id} className="transition-colors hover:bg-slate-50/80">
                    <td data-label="SKU" className="whitespace-nowrap px-3 py-3 text-sm font-semibold tabular-nums text-slate-900">
                      {p.sku}
                    </td>
                    <td data-label="Tên hàng hóa" className="px-3 py-3 font-medium text-slate-900">{p.name}</td>
                    <td data-label="Danh mục" className="whitespace-nowrap px-3 py-3">
                      {p.categoryName ? (
                        <Badge variant="default" className="rounded-md font-normal">
                          {p.categoryName}
                        </Badge>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td data-label="Loại hàng" className="whitespace-nowrap px-3 py-3 text-slate-700">{PRODUCT_TYPE_LABELS[p.productType]}</td>
                    <td data-label="Đơn vị" className="whitespace-nowrap px-3 py-3 text-slate-700">{p.unit}</td>
                    <td data-label="Quy cách" className="px-3 py-3 text-slate-600">{p.spec || "—"}</td>
                    <td data-label="Tồn tối thiểu" className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-700">
                      {p.minStock === null ? "—" : p.minStock.toLocaleString("vi-VN")}
                    </td>
                    <td data-label="GTIN" className="whitespace-nowrap px-3 py-3 text-sm tabular-nums text-slate-600">
                      {p.gtin || "—"}
                    </td>
                    <td data-label="Trạng thái" className="whitespace-nowrap px-3 py-3">
                      <Badge variant={p.isActive ? "success" : "muted"}>
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            p.isActive ? "bg-emerald-500" : "bg-slate-400"
                          }`}
                        />
                        {p.isActive ? "Đang dùng" : "Ngưng"}
                      </Badge>
                    </td>
                    {(canUpdate || canDelete) && (
                      <td data-actions="" className="px-3 py-3 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              aria-label={`Thao tác hàng hóa ${p.sku}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-400 bg-slate-100 text-slate-800 shadow-sm transition-colors hover:bg-slate-200"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-40">
                            {canUpdate && (
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditing(p);
                                  setFormOpen(true);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                <span>Sửa hàng hóa</span>
                              </DropdownMenuItem>
                            )}
                            {canDelete && (
                              <DropdownMenuItem
                                onClick={() => setDeleting(p)}
                                className="text-red-600 focus:bg-red-50 focus:text-red-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Xóa hàng hóa</span>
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
            Hiển thị {paginatedProducts.length} / {filteredProducts.length} hàng hóa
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
        <ProductForm
          editing={editing}
          categories={categories}
          existingSkus={products.map((product) => product.sku)}
          onSubmit={(input) => (editing ? onUpdate(editing.id, input) : onCreate(input))}
          onClose={() => setFormOpen(false)}
        />
      )}

      <ConfirmDialog
        cancelVariant="neutral"
        open={deleting !== null}
        title="Xác nhận xóa hàng hóa"
        description={
          deleting
            ? `Bạn có chắc muốn xóa hàng hóa ${deleting.sku} (${deleting.name})? Hành động này không thể hoàn tác.`
            : ""
        }
        loading={deletingLoading}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
}
