"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { createAccount, getRoleMatrix, listAccounts, resetAccountPassword, saveRolePermissions, updateAccount } from "../service";
import type { Account, AccountCreateInput, AccountUpdateInput, RoleMatrix } from "../types";

export function useAccounts() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [matrix, setMatrix] = useState<RoleMatrix | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    const [users, roles] = await Promise.all([listAccounts(), getRoleMatrix()]);
    setAccounts(users);
    setMatrix(roles);
    setError(null);
  }, []);

  useEffect(() => {
    reload().catch((e) => setError(errorMessage(e)));
  }, [reload]);

  /** Trả true khi làm xong, để hộp thoại biết mà đóng */
  async function run(action: () => Promise<void>, done: string, failTitle: string): Promise<boolean> {
    setSaving(true);
    try {
      await action();
      notify.success(done);
    } catch (e) {
      notify.error(failTitle, errorMessage(e));
      return false;
    } finally {
      setSaving(false);
    }
    // đã lưu rồi: nạp lại lỗi thì báo riêng, không coi là lưu hỏng
    await reload().catch((e) => setError(errorMessage(e)));
    return true;
  }

  return {
    accounts,
    matrix,
    error,
    saving,
    create: (input: AccountCreateInput) =>
      run(() => createAccount(input), `Đã tạo tài khoản ${input.email}`, "Không tạo được tài khoản"),
    update: (id: number, input: AccountUpdateInput, done: string) =>
      run(() => updateAccount(id, input), done, "Không cập nhật được tài khoản"),
    resetPassword: (id: number, password: string) =>
      run(() => resetAccountPassword(id, password), "Đã đặt mật khẩu mới", "Không đặt lại được mật khẩu"),
    saveRole: (role: string, name: string, permissions: string[]) =>
      run(
        async () => {
          setMatrix(await saveRolePermissions(role, permissions));
        },
        `Đã lưu quyền của ${name}`,
        "Không lưu được phân quyền",
      ),
  };
}
