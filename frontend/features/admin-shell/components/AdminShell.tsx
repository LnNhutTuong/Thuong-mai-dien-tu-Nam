"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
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
    <div className="flex min-h-screen">
      <aside className="w-60 shrink-0 border-r bg-white">
        <div className="border-b p-4 font-semibold text-brand">Mekong Green AI</div>
        <Sidebar items={items} currentPath={pathname} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b bg-white px-6 py-3">
          <div className="text-sm">
            <span className="font-medium">{userName}</span>
            <span className="ml-2 rounded bg-green-100 px-2 py-0.5 text-xs text-green-800">{roleName}</span>
          </div>
          <Button variant="secondary" onClick={onLogout}>
            Đăng xuất
          </Button>
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
