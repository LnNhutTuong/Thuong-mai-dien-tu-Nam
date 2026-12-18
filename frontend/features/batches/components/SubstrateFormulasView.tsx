"use client";

import { useState } from "react";
import { Alert } from "@/shared/ui/Alert";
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
}

export function SubstrateFormulasView({ canCreate, canUpdate, canDelete }: SubstrateFormulasViewProps) {
  const { formulas, products, loading, error, create, update, remove } = useSubstrateFormulas();
  const [editing, setEditing] = useState<SubstrateFormula | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<SubstrateFormula | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    const result = await remove(deleting.id);
    setDeleteLoading(false);
    setDeleting(null);
    setActionError(result.ok ? null : result.error);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Công thức phôi</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">Lưu định lượng nguyên liệu trộn, túi PP và nút bông cho số bịch cơ sở. Khi gắn vào Lô, định lượng được quy đổi theo số bịch của Lô.</p>
        </div>
        {canCreate && <Button onClick={() => { setEditing(null); setFormOpen(true); }}>Tạo công thức</Button>}
      </div>
      {(error || actionError) && <Alert message={error ?? actionError ?? ""} />}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-800">Danh sách công thức phôi</div>
        {loading && formulas.length === 0 ? <div className="space-y-3 p-4"><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" /></div> : formulas.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">Chưa có công thức phôi.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>
                <th className="px-4 py-3">Công thức</th><th className="px-4 py-3">Số bịch cơ sở</th>
                <th className="px-4 py-3">Nguyên liệu</th><th className="px-4 py-3 text-right">Thao tác</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">{formulas.map((formula) => (
                <tr key={formula.id} className="align-top">
                  <td className="px-4 py-3 font-medium text-slate-900">{formula.name}</td>
                  <td className="px-4 py-3 tabular-nums">{formula.baseBagCount.toLocaleString("vi-VN")} bịch</td>
                  <td className="px-4 py-3"><ul className="space-y-1 text-slate-600">{formula.items.map((item) => (
                    <li key={item.id}>{item.sku} · {item.productName}: <strong>{item.quantity} {item.unit}</strong></li>
                  ))}</ul></td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {canUpdate && <Button size="sm" variant="secondary" onClick={() => { setEditing(formula); setFormOpen(true); }}>Sửa</Button>}
                    {canDelete && <Button size="sm" variant="ghost" className="ml-1 text-red-600" onClick={() => setDeleting(formula)}>Xóa</Button>}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
      {formOpen && <FormulaForm editing={editing} products={products}
        onSubmit={(input) => editing ? update(editing.id, input) : create(input)} onClose={() => setFormOpen(false)} />}
      <ConfirmDialog open={deleting !== null} title="Xóa công thức phôi?"
        description={`Công thức “${deleting?.name ?? ""}” sẽ bị xóa. Nếu Lô đã sử dụng công thức này, hệ thống sẽ từ chối xóa.`}
        loading={deleteLoading} onConfirm={() => void confirmDelete()} onCancel={() => setDeleting(null)} />
    </div>
  );
}
