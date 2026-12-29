"use client";

import { KeyRound, Lock, Pencil, Plus, Unlock } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { DataTable, type Column } from "@/shared/ui/DataTable";
import { useAccounts } from "../hooks/useAccounts";
import type { Account } from "../types";
import { AccountModal } from "./AccountModal";
import { PasswordModal } from "./PasswordModal";
import { PermissionMatrix } from "./PermissionMatrix";

type Tab = "accounts" | "permissions";
type Dialog = { kind: "create" } | { kind: "edit" | "password" | "lock"; account: Account };

const TABS: { id: Tab; label: string }[] = [
  { id: "accounts", label: "Tài khoản" },
  { id: "permissions", label: "Phân quyền" },
];

const COLUMNS: Column<Account>[] = [
  {
    key: "name",
    header: "Người dùng",
    render: (u) => (
      <div>
        <p className="font-medium text-slate-900">{u.fullName}</p>
        <p className="text-xs text-slate-500">{u.email}</p>
      </div>
    ),
  },
  {
    key: "employee",
    header: "Hồ sơ",
    render: (u) =>
      u.employeeCode ? (
        <span className="font-mono text-xs">{u.employeeCode}</span>
      ) : (
        <span className="whitespace-nowrap text-slate-400">Không gắn</span>
      ),
  },
  { key: "role", header: "Vai trò", render: (u) => <span className="whitespace-nowrap">{u.roleName}</span> },
  { key: "mfa", header: "2FA", render: (u) => <span className="whitespace-nowrap">{u.mfaEnabled ? "Đã bật" : "Chưa bật"}</span> },
  {
    key: "lastLogin",
    header: "Đăng nhập gần nhất",
    render: (u) => (u.lastLogin ? new Date(u.lastLogin).toLocaleString("vi-VN") : "Chưa lần nào"),
  },
  {
    key: "status",
    header: "Trạng thái",
    render: (u) => (
      <span className={cn("whitespace-nowrap", u.isActive ? "text-emerald-700" : "font-medium text-red-700")}>
        {u.isActive ? "Đang dùng" : "Đã khóa"}
      </span>
    ),
  },
];

export function UsersView({ currentUserId }: { currentUserId: number }) {
  const { accounts, matrix, error, saving, create, update, resetPassword, saveRole } = useAccounts();
  const [tab, setTab] = useState<Tab>("accounts");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Tài khoản &amp; phân quyền</h1>
          <p className="mt-1 text-sm text-slate-500">Chỉ Super Admin thấy trang này</p>
        </div>
        {tab === "accounts" && (
          <Button disabled={!matrix} onClick={() => setDialog({ kind: "create" })}>
            <Plus className="h-4 w-4" />
            Tạo tài khoản
          </Button>
        )}
      </div>

      <div className="flex gap-1 border-b border-slate-200" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors",
              tab === t.id ? "border-brand text-brand" : "border-transparent text-slate-500 hover:text-slate-800",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <Alert message={error} />}

      {tab === "accounts" ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <DataTable
            columns={COLUMNS}
            rows={accounts ?? []}
            rowKey={(u) => u.id}
            loading={!accounts && !error}
            actions={(u) => (
              <>
                <Button size="sm" variant="neutral" onClick={() => setDialog({ kind: "edit", account: u })}>
                  <Pencil className="h-3.5 w-3.5" />
                  Sửa
                </Button>
                {u.id !== currentUserId && (
                  <>
                    <Button size="sm" variant="tonal" onClick={() => setDialog({ kind: "password", account: u })}>
                      <KeyRound className="h-3.5 w-3.5" />
                      Đặt lại mật khẩu
                    </Button>
                    {u.isActive ? (
                      <Button size="sm" variant="dangerSoft" onClick={() => setDialog({ kind: "lock", account: u })}>
                        <Lock className="h-3.5 w-3.5" />
                        Khóa
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="tonal"
                        disabled={saving}
                        onClick={() => void update(u.id, { isActive: true }, `Đã mở khóa ${u.email}`)}
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        Mở khóa
                      </Button>
                    )}
                  </>
                )}
              </>
            )}
          />
        </div>
      ) : (
        matrix && <PermissionMatrix matrix={matrix} saving={saving} onSave={saveRole} />
      )}

      {matrix && (dialog?.kind === "create" || dialog?.kind === "edit") && (
        <AccountModal
          account={dialog.kind === "edit" ? dialog.account : null}
          roles={matrix.roles}
          isSelf={dialog.kind === "edit" && dialog.account.id === currentUserId}
          saving={saving}
          onCreate={create}
          onUpdate={update}
          onClose={close}
        />
      )}
      {dialog?.kind === "password" && (
        <PasswordModal account={dialog.account} saving={saving} onSubmit={resetPassword} onClose={close} />
      )}
      <ConfirmDialog
        open={dialog?.kind === "lock"}
        title="Khóa tài khoản?"
        description={
          dialog?.kind === "lock"
            ? `${dialog.account.email} bị đăng xuất ngay và không đăng nhập được cho tới khi mở khóa.`
            : ""
        }
        confirmLabel="Khóa tài khoản"
        loadingLabel="Đang khóa..."
        icon={Lock}
        cancelVariant="neutral"
        loading={saving}
        onCancel={close}
        onConfirm={() => {
          if (dialog?.kind !== "lock") return;
          void update(dialog.account.id, { isActive: false }, `Đã khóa ${dialog.account.email}`).then(close);
        }}
      />
    </div>
  );
}
