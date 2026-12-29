"use client";

import { Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { Skeleton } from "@/shared/ui/Skeleton";
import { useSubstrateFormulas } from "../hooks/useSubstrateFormulas";
import type { SubstrateFormula } from "../types";
import { FormulaForm } from "./FormulaForm";

export interface SubstrateFormulasViewProps {
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  embedded?: boolean;
  batchCounts?: Readonly<Record<number, number>>;
  openCreateSignal?: number;
  onCreateHandled?: () => void;
}

export function SubstrateFormulasView({
  canCreate,
  canUpdate,
  canDelete,
  embedded = false,
  batchCounts,
  openCreateSignal = 0,
  onCreateHandled,
}: SubstrateFormulasViewProps) {
  const { formulas, products, loading, error, create, update, remove } = useSubstrateFormulas();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<SubstrateFormula | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<SubstrateFormula | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (openCreateSignal > 0) {
      setEditing(null);
      setFormOpen(true);
      onCreateHandled?.();
    }
  }, [openCreateSignal, onCreateHandled]);

  const filteredFormulas = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return formulas;
    return formulas.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.items.some(
          (item) =>
            item.sku.toLowerCase().includes(q) || item.productName.toLowerCase().includes(q),
        ),
    );
  }, [formulas, search]);

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    const result = await remove(deleting.id);
    setDeleteLoading(false);
    setDeleting(null);
    setActionError(result.ok ? null : result.error);
  }

  return (
    <div className="space-y-4">
      {!embedded && (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Công thức phôi</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">
              Lưu định lượng nguyên liệu trộn, túi PP và nút bông cho số bịch cơ sở. Khi gắn vào Lô, định lượng được quy đổi theo số bịch của Lô.
            </p>
          </div>
          {canCreate && (
            <Button onClick={() => { setEditing(null); setFormOpen(true); }}>
              + Tạo công thức
            </Button>
          )}
        </div>
      )}

      {(error || actionError) && <Alert message={error ?? actionError ?? ""} />}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <div className="text-sm font-semibold text-slate-900">Danh sách công thức phôi</div>
            <div className="mt-0.5 text-xs text-slate-500">
              Lưu định lượng nguyên liệu trộn, túi PP và nút bông theo số bịch cơ sở
            </div>
          </div>
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên công thức hoặc mã nguyên liệu"
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        {loading && formulas.length === 0 ? (
          <div className="space-y-3 p-4">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : filteredFormulas.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">Chưa có công thức phôi phù hợp.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-list w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Công thức</th>
                  <th className="px-4 py-3">Số bịch cơ sở</th>
                  <th className="px-4 py-3">Nguyên liệu</th>
                  <th className="px-4 py-3">Lô đang dùng</th>
                  <th className="px-5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredFormulas.map((formula) => (
                  <tr key={formula.id} className="align-top hover:bg-slate-50/60">
                    <td data-label="Công thức" className="px-5 py-3.5 font-semibold text-slate-900">{formula.name}</td>
                    <td data-label="Số bịch cơ sở" className="px-4 py-3.5 tabular-nums text-slate-800">
                      {formula.baseBagCount.toLocaleString("vi-VN")} bịch
                    </td>
                    <td data-label="Nguyên liệu" className="px-4 py-3.5">
                      <ul className="space-y-1.5 text-slate-700">
                        {formula.items.map((item) => (
                          <li key={item.id} className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-600">
                              {item.sku}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span>{item.productName}:</span>
                            <strong className="text-slate-900">
                              {item.quantity} {item.unit}
                            </strong>
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td data-label="Lô đang dùng" className="px-4 py-3.5">
                      {(() => {
                        const count = batchCounts?.[formula.id] ?? 0;
                        return count > 0 ? (
                          <Badge variant="success">{count} lô</Badge>
                        ) : (
                          <Badge variant="muted">0 lô</Badge>
                        );
                      })()}
                    </td>
                    <td data-actions="" className="whitespace-nowrap px-5 py-3.5 text-right">
                      {canUpdate && (
                        <Button
                          size="sm"
                          variant="tonal"
                          onClick={() => {
                            setEditing(formula);
                            setFormOpen(true);
                          }}
                        >
                          Sửa
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          size="sm"
                          variant="dangerSoft"
                          className="ml-1"
                          onClick={() => setDeleting(formula)}
                        >
                          Xóa
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/40 px-5 py-3 text-xs text-slate-500">
          <span>
            Hiển thị {filteredFormulas.length} / {formulas.length} công thức
          </span>
          <span>Định lượng tự động quy đổi khi gắn vào Lô sản xuất</span>
        </div>
      </div>

      {formOpen && (
        <FormulaForm
          editing={editing}
          products={products}
          onSubmit={(input) => (editing ? update(editing.id, input) : create(input))}
          onClose={() => setFormOpen(false)}
        />
      )}

      <ConfirmDialog
        cancelVariant="neutral"
        open={deleting !== null}
        title="Xóa công thức phôi?"
        description={`Công thức “${deleting?.name ?? ""}” sẽ bị xóa. Nếu Lô đã sử dụng công thức này, hệ thống sẽ từ chối xóa.`}
        loading={deleteLoading}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
