"use client";

import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { Trash2, type LucideIcon } from "lucide-react";
import { Button } from "./Button";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  /** Chữ trên nút khi đang xử lý */
  loadingLabel?: string;
  icon?: LucideIcon;
  cancelLabel?: string;
  cancelVariant?: "secondary" | "neutral";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Xóa",
  loadingLabel = "Đang xóa...",
  icon: Icon = Trash2,
  cancelLabel = "Hủy",
  cancelVariant = "secondary",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <AlertDialog.Root open={open} onOpenChange={(isOpen) => { if (!isOpen && !loading) onCancel(); }}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px]" />
        <AlertDialog.Content className="admin-surface fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto overscroll-contain max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xl focus:outline-none">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
              <AlertDialog.Title className="text-base font-semibold text-slate-900">{title}</AlertDialog.Title>
              <AlertDialog.Description className="text-sm text-slate-600">{description}</AlertDialog.Description>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant={cancelVariant} disabled={loading} onClick={onCancel}>
                {cancelLabel}
              </Button>
            </AlertDialog.Cancel>
            <Button variant="danger" disabled={loading} onClick={onConfirm}>
              {loading ? loadingLabel : confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
