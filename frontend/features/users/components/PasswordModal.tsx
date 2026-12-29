"use client";

import { useState, type FormEvent } from "react";
import { notify } from "@/shared/toast";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { TextField } from "@/shared/ui/TextField";
import type { Account } from "../types";

interface Props {
  account: Account;
  saving: boolean;
  onSubmit: (id: number, password: string) => Promise<boolean>;
  onClose: () => void;
}

export function PasswordModal({ account, saving, onSubmit, onClose }: Props) {
  const [password, setPassword] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (password.length < 8) return notify.error("Mật khẩu cần ít nhất 8 ký tự");
    if (await onSubmit(account.id, password)) onClose();
  }

  return (
    <Modal title="Đặt lại mật khẩu" description={`${account.email} sẽ bị đăng xuất khỏi mọi thiết bị.`} onClose={onClose}>
      <form noValidate onSubmit={submit} className="space-y-3">
        <TextField
          label="Mật khẩu mới"
          type="password"
          required
          autoComplete="new-password"
          hint="Ít nhất 8 ký tự"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="neutral" onClick={onClose}>Hủy</Button>
          <Button type="submit" disabled={saving}>{saving ? "Đang lưu..." : "Đặt mật khẩu"}</Button>
        </div>
      </form>
    </Modal>
  );
}
