"use client";

import { useCallback, useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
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
  const [actionError, setActionError] = useState<string | null>(null);

  const selected = warehouses.find((w) => w.id === selectedId) ?? null;
  const handleBinsChanged = useCallback(() => void reload(), [reload]);

  async function handleDelete(w: Warehouse) {
    if (!window.confirm(`Xóa kho ${w.code}?`)) return;
    const result = await remove(w.id);
    setActionError(result.ok ? null : result.error);
    if (result.ok && selectedId === w.id) setSelectedId(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-brand">Kho & vị trí kệ</h1>
        {canCreate && <Button onClick={() => { setEditing(null); setFormOpen(true); }}>+ Thêm kho</Button>}
      </div>
      {error && <Alert message={error} />}
      {actionError && <Alert message={actionError} />}

      <section className="rounded-xl bg-white p-4 shadow-sm">
        {loading ? (
          <p className="text-sm text-gray-500">Đang tải...</p>
        ) : warehouses.length === 0 ? (
          <p className="text-sm text-gray-500">Chưa có kho nào.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b text-gray-500">
              <tr><th className="py-2">Mã</th><th>Tên kho</th><th>Loại</th><th>Số kệ</th><th>Trạng thái</th><th /></tr>
            </thead>
            <tbody>
              {warehouses.map((w) => (
                <tr key={w.id} className={`border-b last:border-0 ${w.id === selectedId ? "bg-green-50" : ""}`}>
                  <td className="py-2 font-medium">{w.code}</td>
                  <td>{w.name}</td>
                  <td>{WAREHOUSE_KIND_LABELS[w.kind]}</td>
                  <td>{w.binCount}</td>
                  <td>{w.isActive ? "Đang dùng" : "Ngưng"}</td>
                  <td className="space-x-2 text-right">
                    <Button variant="secondary" onClick={() => setSelectedId(w.id)}>Xem kệ</Button>
                    {canUpdate && <Button variant="secondary" onClick={() => { setEditing(w); setFormOpen(true); }}>Sửa</Button>}
                    {canDelete && <Button variant="danger" onClick={() => void handleDelete(w)}>Xóa</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
          onSubmit={(input) => (editing ? update(editing.id, input) : create(input))}
          onClose={() => setFormOpen(false)}
        />
      )}
    </div>
  );
}
