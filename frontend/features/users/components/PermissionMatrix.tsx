"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/shared/ui/Button";
import type { Role, RoleMatrix } from "../types";

interface Props {
  matrix: RoleMatrix;
  saving: boolean;
  onSave: (role: string, name: string, permissions: string[]) => Promise<boolean>;
}

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

export function PermissionMatrix({ matrix, saving, onSave }: Props) {
  const [code, setCode] = useState("farm_manager");
  // bản nháp theo từng vai trò, chuyển qua lại không mất dấu đã tích
  const [drafts, setDrafts] = useState<Record<string, string[]>>({});
  const role: Role | undefined = matrix.roles.find((r) => r.code === code) ?? matrix.roles[0];
  if (!role) return null;

  const checked = drafts[role.code] ?? role.permissions;
  const dirty = !sameSet(checked, role.permissions);

  function toggle(module: string, action: string, on: boolean) {
    const key = `${module}:${action}`;
    let next = on ? [...checked, key] : checked.filter((p) => p !== key);
    // bỏ quyền Xem thì bỏ cả nhóm, tích quyền khác thì kèm quyền Xem
    if (!on && action === "view") next = next.filter((p) => !p.startsWith(`${module}:`));
    if (on && !next.includes(`${module}:view`)) next.push(`${module}:view`);
    setDrafts((prev) => ({ ...prev, [role!.code]: [...new Set(next)] }));
  }

  async function save() {
    if (!role) return;
    if (await onSave(role.code, role.name, checked)) {
      setDrafts(({ [role.code]: _saved, ...rest }) => rest);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Vai trò">
        {matrix.roles.map((r) => (
          <button
            key={r.code}
            type="button"
            role="tab"
            aria-selected={r.code === role.code}
            onClick={() => setCode(r.code)}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
              r.code === role.code
                ? "border-brand bg-brand text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
            )}
          >
            {r.name} ({r.userCount})
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white" role="region" aria-label="Quyền theo chức năng" tabIndex={0}>
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600">
            <tr>
              <th className="sticky left-0 z-10 bg-slate-50 px-4 py-2.5 text-left font-medium">Chức năng</th>
              {matrix.actions.map((a) => (
                <th key={a.code} className="px-3 py-2.5 text-center font-medium">{a.label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {matrix.modules.map((m) => (
              <tr key={m.code}>
                <th scope="row" className="sticky left-0 z-10 bg-white px-4 py-2.5 text-left font-medium text-slate-800">{m.label}</th>
                {matrix.actions.map((a) => (
                  <td key={a.code} className="px-3 py-2.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`${a.label} ${m.label}`}
                      className="h-4 w-4 accent-brand disabled:cursor-not-allowed"
                      disabled={!role.editable || saving}
                      checked={checked.includes(`${m.code}:${a.code}`)}
                      onChange={(e) => toggle(m.code, a.code, e.target.checked)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          {role.editable
            ? "Có hiệu lực ngay ở lần bấm tiếp theo của người dùng. Menu của họ đổi sau khi tải lại trang."
            : "Super Admin luôn có toàn quyền."}
        </p>
        {role.editable && (
          <div className="flex flex-wrap gap-2">
            {dirty && (
              <Button variant="neutral" onClick={() => setDrafts(({ [role.code]: _d, ...rest }) => rest)}>
                Bỏ thay đổi
              </Button>
            )}
            <Button disabled={!dirty || saving || checked.length === 0} onClick={() => void save()}>
              {saving ? "Đang lưu..." : `Lưu quyền ${role.name}`}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
