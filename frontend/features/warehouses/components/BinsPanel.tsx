"use client";

import { useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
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
  const [actionError, setActionError] = useState<string | null>(null);

  async function handleDelete(bin: Bin) {
    if (!window.confirm(`Xóa kệ ${bin.code}?`)) return;
    const result = await remove(bin.id);
    setActionError(result.ok ? null : result.error);
  }

  return (
    <section className="rounded-xl bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">Vị trí kệ — {warehouse.name}</h2>
        {canCreate && (
          <Button onClick={() => { setEditing(null); setFormOpen(true); }}>+ Thêm kệ</Button>
        )}
      </div>
      {error && <Alert message={error} />}
      {actionError && <Alert message={actionError} />}
      {loading ? (
        <p className="text-sm text-gray-500">Đang tải...</p>
      ) : bins.length === 0 ? (
        <p className="text-sm text-gray-500">Kho này chưa có vị trí kệ nào.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="border-b text-gray-500">
            <tr><th className="py-2">Mã kệ</th><th>Mô tả</th><th>Trạng thái</th><th /></tr>
          </thead>
          <tbody>
            {bins.map((b) => (
              <tr key={b.id} className="border-b last:border-0">
                <td className="py-2 font-medium">{b.code}</td>
                <td>{b.description || "—"}</td>
                <td>{b.isActive ? "Đang dùng" : "Ngưng"}</td>
                <td className="space-x-2 text-right">
                  {canUpdate && <Button variant="secondary" onClick={() => { setEditing(b); setFormOpen(true); }}>Sửa</Button>}
                  {canDelete && <Button variant="danger" onClick={() => void handleDelete(b)}>Xóa</Button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {formOpen && (
        <BinForm
          editing={editing}
          onSubmit={(input) => (editing ? update(editing.id, input) : create(input))}
          onClose={() => setFormOpen(false)}
        />
      )}
    </section>
  );
}
