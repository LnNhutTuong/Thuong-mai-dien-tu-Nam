"use client";

import { Eye, Loader2, Pencil, Plus, Trash2, Warehouse as WarehouseIcon } from "lucide-react";
import { useCallback, useState } from "react";
import { cn } from "@/lib/utils";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { useWarehouses } from "../hooks/useWarehouses";
import { WAREHOUSE_KIND_LABELS, type Warehouse } from "../types";
import { BinsPanel } from "./BinsPanel";
import { WarehouseForm } from "./WarehouseForm";

export interface WarehousesViewProps {
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export function WarehousesView({ canCreate, canUpdate, canDelete }: WarehousesViewProps) {
  const { warehouses, loading, error, reload, create, update, remove } = useWarehouses();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Warehouse | null>(null);
  const [deleting, setDeleting] = useState<Warehouse | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const selected = warehouses.find((w) => w.id === selectedId) ?? null;
  const handleBinsChanged = useCallback(() => void reload(), [reload]);

  async function confirmDelete() {
    if (!deleting) return;
    setDeletingBusy(true);
    const result = await remove(deleting.id);
    setDeletingBusy(false);
    if (result.ok && selectedId === deleting.id) {
      setSelectedId(null);
    }
    setDeleting(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Kho & vị trí kệ</h1>
          <p className="mt-1 text-sm text-slate-500">Quản lý danh sách kho và sơ đồ kệ lưu trữ hàng hóa.</p>
        </div>
        {canCreate && (
          <Button onClick={() => { setEditing(null); setFormOpen(true); }}>
            <Plus className="h-4 w-4" />
            Thêm kho
          </Button>
        )}
      </div>

      {error && <Alert message={error} />}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center gap-2 p-8 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Đang tải danh sách kho...
          </div>
        ) : warehouses.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-10 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <WarehouseIcon className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-slate-700">Chưa có kho nào</p>
            <p className="text-xs text-slate-500">Nhấn &ldquo;Thêm kho&rdquo; để tạo kho đầu tiên.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Mã kho</th>
                  <th className="px-4 py-3">Tên kho</th>
                  <th className="px-4 py-3">Loại kho</th>
                  <th className="px-4 py-3">Số kệ</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {warehouses.map((w) => {
                  const isSelected = w.id === selectedId;
                  return (
                    <tr
                      key={w.id}
                      className={cn(
                        "transition-colors hover:bg-slate-50/80",
                        isSelected && "bg-emerald-50/50 hover:bg-emerald-50/70",
                      )}
                    >
                      <td className="px-4 py-3 text-sm font-semibold text-slate-900">{w.code}</td>
                      <td className="px-4 py-3 font-medium text-slate-800">{w.name}</td>
                      <td className="px-4 py-3">
                        <Badge variant="default">{WAREHOUSE_KIND_LABELS[w.kind]}</Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{w.binCount}</td>
                      <td className="px-4 py-3">
                        <Badge variant={w.isActive ? "success" : "muted"}>
                          {w.isActive ? "Đang dùng" : "Ngưng"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant={isSelected ? "primary" : "secondary"}
                            size="sm"
                            onClick={() => setSelectedId(w.id)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Xem kệ
                          </Button>
                          {canUpdate && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Sửa kho"
                              onClick={() => { setEditing(w); setFormOpen(true); }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Xóa kho"
                              className="text-red-600 hover:bg-red-50 hover:text-red-700"
                              onClick={() => setDeleting(w)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selected && (
        <BinsPanel
          key={selected.id}
          warehouse={selected}
          canCreate={canCreate}
          canUpdate={canUpdate}
          canDelete={canDelete}
          onChanged={handleBinsChanged}
        />
      )}

      {formOpen && (
        <WarehouseForm
          editing={editing}
          existingWarehouses={warehouses}
          onSubmit={(input) => (editing ? update(editing.id, input) : create(input))}
          onClose={() => setFormOpen(false)}
        />
      )}

      <ConfirmDialog
        open={deleting !== null}
        title="Xác nhận xóa kho"
        description={
          deleting
            ? `Bạn có chắc muốn xóa kho "${deleting.name}" (${deleting.code})? Thao tác này không thể hoàn tác.`
            : ""
        }
        loading={deletingBusy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
