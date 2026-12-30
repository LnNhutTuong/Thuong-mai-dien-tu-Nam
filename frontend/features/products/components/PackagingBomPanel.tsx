"use client";

import { useEffect, useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { Skeleton } from "@/shared/ui/Skeleton";
import type { UsePackagingBoms } from "../hooks/usePackagingBoms";
import type { PackagingBom, Product } from "../types";
import { PackagingBomForm } from "./PackagingBomForm";

export interface PackagingBomPanelProps {
  state: UsePackagingBoms;
  products: Product[];
  canUpdate: boolean;
  canDelete: boolean;
  openCreateSignal: number;
  onCreateHandled: () => void;
}

export function PackagingBomPanel({
  state,
  products,
  canUpdate,
  canDelete,
  openCreateSignal,
  onCreateHandled,
}: PackagingBomPanelProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PackagingBom | null>(null);
  const [deleting, setDeleting] = useState<PackagingBom | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  useEffect(() => {
    if (openCreateSignal > 0) {
      setEditing(null);
      setFormOpen(true);
      onCreateHandled();
    }
  }, [openCreateSignal, onCreateHandled]);

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    await state.remove(deleting.id);
    setDeleteLoading(false);
    setDeleting(null);
  }

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      {state.error && <Alert message={state.error} />}
      {state.loading ? (
        <Skeleton className="h-24 w-full" />
      ) : state.boms.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-400">
          Chưa có BOM đóng gói. Cần có hàng loại “Thành phẩm” và “Bao bì thành phẩm” trước.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {state.boms.map((bom) => (
            <li key={bom.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {bom.sku} · {bom.productName}
                </div>
                <div className="text-xs text-slate-500">
                  Định mức cho {bom.baseQuantity.toLocaleString("vi-VN")} {bom.unit}
                </div>
                <ul className="mt-1.5 space-y-0.5 text-sm text-slate-700">
                  {bom.items.map((item) => (
                    <li key={item.productId}>
                      {item.quantity.toLocaleString("vi-VN", { maximumFractionDigits: 6 })} {item.unit} · {item.productName}{" "}
                      <span className="font-mono text-xs text-slate-400">{item.sku}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex gap-2">
                {canUpdate && (
                  <Button
                    size="sm"
                    variant="tonal"
                    onClick={() => {
                      setEditing(bom);
                      setFormOpen(true);
                    }}
                  >
                    Sửa
                  </Button>
                )}
                {canDelete && (
                  <Button size="sm" variant="dangerSoft" onClick={() => setDeleting(bom)}>
                    Xóa
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {formOpen && (
        <PackagingBomForm
          bom={editing}
          boms={state.boms}
          products={products}
          onSubmit={(input) => (editing ? state.update(editing.id, input) : state.create(input))}
          onClose={() => setFormOpen(false)}
        />
      )}

      <ConfirmDialog
        cancelVariant="neutral"
        open={deleting !== null}
        title="Xóa BOM đóng gói?"
        description={deleting ? `BOM của ${deleting.sku} · ${deleting.productName} sẽ bị xóa. Bao bì đã xuất không thay đổi.` : ""}
        loading={deleteLoading}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
}
