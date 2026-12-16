"use client";

import { LogOut, Sprout, User } from "lucide-react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { useNavItems } from "../hooks/useNavItems";
import { Sidebar } from "./Sidebar";

export interface AdminShellProps {
  userName: string;
  roleName: string;
  permissions: readonly string[];
  onLogout: () => void;
  children: ReactNode;
}

export function AdminShell({ userName, roleName, permissions, onLogout, children }: AdminShellProps) {
  const pathname = usePathname();
  const items = useNavItems(permissions);

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="w-64 shrink-0 border-r border-slate-200 bg-white">
        <div className="flex h-14 items-center gap-2.5 border-b border-slate-200 px-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/10 text-brand">
            <Sprout className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold text-slate-900">Mekong Green AI</div>
            <div className="text-[11px] text-slate-500">Hệ thống ERP / WMS</div>
          </div>
        </div>
        <Sidebar items={items} currentPath={pathname} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-6">
          <div className="flex items-center gap-2.5 text-sm">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-slate-600">
              <User className="h-3.5 w-3.5" />
            </div>
            <span className="font-medium text-slate-900">{userName}</span>
            <Badge variant="brand">{roleName}</Badge>
          </div>
          <Button variant="secondary" size="sm" onClick={onLogout}>
            <LogOut className="h-3.5 w-3.5" />
            Đăng xuất
          </Button>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
