"use client";

import {
  BarChart3,
  LayoutDashboard,
  Layers,
  QrCode,
  ShoppingBag,
  Users,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Badge } from "@/shared/ui/Badge";
import type { NavItem } from "../types";

const NAV_ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  ecom: ShoppingBag,
  batch: Layers,
  warehouse: Warehouse,
  hr: Users,
  trace: QrCode,
  finance: BarChart3,
};

export interface SidebarProps {
  items: readonly NavItem[];
  currentPath: string;
}

export function Sidebar({ items, currentPath }: SidebarProps) {
  return (
    <nav className="space-y-1 p-3">
      {items.map((item) => {
        const Icon = NAV_ICONS[item.key] ?? LayoutDashboard;
        if (item.href === null) {
          return (
            <div
              key={item.key}
              className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-400"
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              <Badge variant="muted" className="px-1.5 py-0 text-[10px]">
                Sắp có
              </Badge>
            </div>
          );
        }
        const active = currentPath === `${item.href}` || currentPath.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.key}
            href={item.href}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-brand text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
