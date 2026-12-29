"use client";

import { useState, type FormEvent } from "react";
import { notify } from "@/shared/toast";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import type { Account, AccountCreateInput, AccountUpdateInput, Role } from "../types";

interface Props {
  /** null = tạo mới */
  account: Account | null;
  roles: readonly Role[];
  isSelf: boolean;
  saving: boolean;
  onCreate: (input: AccountCreateInput) => Promise<boolean>;
  onUpdate: (id: number, input: AccountUpdateInput, done: string) => Promise<boolean>;
  onClose: () => void;
}

export function AccountModal({ account, roles, isSelf, saving, onCreate, onUpdate, onClose }: Props) {
  const [email, setEmail] = useState(account?.email ?? "");
  const [fullName, setFullName] = useState(account?.fullName ?? "");
  const [role, setRole] = useState(account?.role ?? "farm_technician");
  const [password, setPassword] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!account && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return notify.error("Email chưa đúng");
    if (!fullName.trim()) return notify.error("Vui lòng nhập họ tên");
    if (!account && password.length < 8) return notify.error("Mật khẩu cần ít nhất 8 ký tự");
    const ok = account
      ? await onUpdate(account.id, { fullName: fullName.trim(), role }, "Đã cập nhật tài khoản")
      : await onCreate({ email: email.trim(), fullName: fullName.trim(), password, role });
    if (ok) onClose();
  }

  return (
    <Modal title={account ? `Sửa ${account.email}` : "Tạo tài khoản"} onClose={onClose}>
      <form noValidate onSubmit={submit} className="space-y-3">
        {!account && (
          <TextField label="Email đăng nhập" type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        )}
        <TextField label="Họ tên" required maxLength={255} value={fullName} onChange={(e) => setFullName(e.target.value)} />
        <SelectField
          label="Vai trò"
          required
          disabled={isSelf}
          options={roles.map((r) => ({ value: r.code, label: r.name }))}
          value={role}
          onChange={(e) => setRole(e.target.value)}
        />
        {isSelf && <p className="text-xs text-slate-500">Không tự đổi vai trò của chính mình.</p>}
        {!account && (
          <TextField
            label="Mật khẩu ban đầu"
            type="password"
            required
            autoComplete="new-password"
            hint="Ít nhất 8 ký tự. Gửi riêng cho người dùng."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="neutral" onClick={onClose}>Hủy</Button>
          <Button type="submit" disabled={saving}>{saving ? "Đang lưu..." : account ? "Lưu" : "Tạo tài khoản"}</Button>
        </div>
      </form>
    </Modal>
  );
}
