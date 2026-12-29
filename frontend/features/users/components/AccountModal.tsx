"use client";

import { useState, type FormEvent } from "react";
import { notify } from "@/shared/toast";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import { useEmployeeOptions } from "../hooks/useEmployeeOptions";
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

/** Không thuộc nhân viên nào: quản trị hệ thống, người ngoài trại. */
const NO_EMPLOYEE = "none";

/** Chức danh chỉ gợi ý vai trò, người tạo vẫn chọn lại được. */
const SUGGESTED_ROLE: Record<string, string> = {
  farm_manager: "farm_manager",
  farm_technician: "farm_technician",
  warehouse_keeper: "warehouse_keeper",
  sales: "sales_cs",
  accountant_qc: "accountant_qc",
};

export function AccountModal({ account, roles, isSelf, saving, onCreate, onUpdate, onClose }: Props) {
  const { options, error } = useEmployeeOptions();
  const [owner, setOwner] = useState(
    account ? (account.employeeId === null ? NO_EMPLOYEE : String(account.employeeId)) : "",
  );
  const [email, setEmail] = useState(account?.email ?? "");
  const [ownName, setOwnName] = useState(account?.fullName ?? "");
  const [role, setRole] = useState(account?.role ?? "farm_technician");
  const [password, setPassword] = useState("");

  const free = (options ?? []).filter((e) => e.userId === null || e.userId === account?.id);
  const employee = free.find((e) => String(e.id) === owner) ?? null;
  const linked = owner !== "" && owner !== NO_EMPLOYEE;
  // hồ sơ đang gắn có thể đã nghỉ việc nên không còn trong danh sách
  const current =
    account?.employeeId && !free.some((e) => e.id === account.employeeId)
      ? [{ value: String(account.employeeId), label: `${account.employeeCode} · ${account.fullName}` }]
      : [];
  const ownerOptions = [
    ...(account ? [] : [{ value: "", label: options || error ? "Chọn nhân viên" : "Đang tải..." }]),
    ...current,
    ...free.map((e) => ({ value: String(e.id), label: `${e.code} · ${e.fullName}` })),
    { value: NO_EMPLOYEE, label: "Không phải nhân viên (tài khoản hệ thống)" },
  ];

  function chooseOwner(value: string) {
    setOwner(value);
    const picked = free.find((e) => String(e.id) === value);
    if (!account && picked) {
      setEmail(picked.email ?? "");
      setRole(SUGGESTED_ROLE[picked.position] ?? "farm_technician");
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!owner) return notify.error("Chọn người dùng tài khoản này");
    if (!account && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return notify.error("Email chưa đúng");
    if (!linked && !ownName.trim()) return notify.error("Vui lòng nhập họ tên");
    if (!account && password.length < 8) return notify.error("Mật khẩu cần ít nhất 8 ký tự");
    const employeeId = linked ? Number(owner) : null;
    const ok = account
      ? await onUpdate(
          account.id,
          { role, employeeId, ...(linked ? {} : { fullName: ownName.trim() }) },
          "Đã cập nhật tài khoản",
        )
      : await onCreate({ email: email.trim(), fullName: linked ? null : ownName.trim(), employeeId, password, role });
    if (ok) onClose();
  }

  return (
    <Modal title={account ? `Sửa ${account.email}` : "Tạo tài khoản"} onClose={onClose}>
      <form noValidate onSubmit={submit} className="space-y-3">
        {error && <Alert message={error} />}
        <SelectField
          label="Người dùng tài khoản"
          required
          options={ownerOptions}
          value={owner}
          onChange={(e) => chooseOwner(e.target.value)}
        />
        {!account && options && free.length === 0 && (
          <p className="text-xs text-slate-500">
            Chưa có nhân viên nào chờ cấp tài khoản. Thêm hồ sơ ở mục Nhân sự trước.
          </p>
        )}
        {linked && (
          <TextField
            label="Họ tên"
            disabled
            value={employee?.fullName ?? account?.fullName ?? ""}
            hint="Lấy từ hồ sơ nhân viên. Muốn đổi thì sửa ở mục Nhân sự."
          />
        )}
        {owner === NO_EMPLOYEE && (
          <TextField label="Họ tên" required maxLength={255} value={ownName} onChange={(e) => setOwnName(e.target.value)} />
        )}
        {!account && (
          <TextField label="Email đăng nhập" type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        )}
        <SelectField
          label="Vai trò (quyền trên hệ thống)"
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
