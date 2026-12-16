"use client";

import { Layers, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { nextBinCode } from "../codeGenerator";
import { useBins } from "../hooks/useBins";
import type { Bin, Warehouse } from "../types";
import { BinForm } from "./BinForm";

export interface BinsPanelProps {
  warehouse: Warehouse;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  onChanged: () => void;
}

export function BinsPanel({ warehouse, canCreate, canUpdate, canDelete, onChanged }: BinsPanelProps) {
  const { bins, loading, error, create, update, remove } = useBins(warehouse.id, onChanged);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Bin | null>(null);
  const [deleting, setDeleting] = useState<Bin | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  async function confirmDelete() {
    if (!deleting) return;
    setDeletingBusy(true);
    await remove(deleting.id);
    setDeletingBusy(false);
    setDeleting(null);
  }

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-slate-900">Vị trí kệ — {warehouse.name}</h2>
          <Badge variant="default">{warehouse.code}</Badge>
        </div>
        {canCreate && (
          <Button size="sm" onClick={() => { setEditing(null); setFormOpen(true); }}>
            <Plus className="h-3.5 w-3.5" />
            Thêm kệ
          </Button>
        )}
      </div>

      {error && (
        <div className="p-4">
          <Alert message={error} />
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Đang tải danh sách kệ...
        </div>
      ) : bins.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 p-8 text-center">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <Layers className="h-4 w-4" />
          </div>
          <p className="text-sm font-medium text-slate-700">Kho này chưa có vị trí kệ nào</p>
          <p className="text-xs text-slate-500">Nhấn &ldquo;Thêm kệ&rdquo; để tạo vị trí mới.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Mã kệ</th>
                <th className="px-4 py-2.5">Mô tả</th>
                <th className="px-4 py-2.5">Trạng thái</th>
                <th className="px-4 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bins.map((b) => (
                <tr key={b.id} className="transition-colors hover:bg-slate-50/80">
                  <td className="px-4 py-2.5 text-sm font-semibold text-slate-900">{b.code}</td>
                  <td className="px-4 py-2.5 text-slate-600">{b.description || "—"}</td>
                  <td className="px-4 py-2.5">
                    <Badge variant={b.isActive ? "success" : "muted"}>
                      {b.isActive ? "Đang dùng" : "Ngưng"}
                    </Badge>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center justify-end gap-1">
                      {canUpdate && (
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Sửa kệ"
                          onClick={() => { setEditing(b); setFormOpen(true); }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Xóa kệ"
                          className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          onClick={() => setDeleting(b)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {formOpen && (
        <BinForm
          editing={editing}
          suggestedCode={editing ? undefined : nextBinCode(bins)}
          onSubmit={(input) => (editing ? update(editing.id, input) : create(input))}
          onClose={() => setFormOpen(false)}
        />
      )}

      <ConfirmDialog
        open={deleting !== null}
        title="Xác nhận xóa vị trí kệ"
        description={deleting ? `Bạn có chắc muốn xóa kệ "${deleting.code}" khỏi kho ${warehouse.name}?` : ""}
        loading={deletingBusy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
}
