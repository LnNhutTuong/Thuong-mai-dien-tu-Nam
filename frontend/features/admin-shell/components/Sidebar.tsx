"use client";

import {
  BarChart3,
  Boxes,
  CalendarClock,
  History,
  ClipboardList,
  LayoutDashboard,
  Layers,
  Package,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Siren,
  Users,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { cn } from "@/lib/utils";
import { Badge } from "@/shared/ui/Badge";
import type { NavItem } from "../types";

const NAV_ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  ecom: ShoppingBag,
  orders: ClipboardList,
  batch: Layers,
  warehouse: Warehouse,
  inventory: Boxes,
  products: Package,
  hr: Users,
  shifts: CalendarClock,
  tasks: Siren,
  trace: QrCode,
  users: ShieldCheck,
  audit: History,
  finance: BarChart3,
};

export interface SidebarProps {
  items: readonly NavItem[];
  currentPath: string;
  onNavigate?: () => void;
}

export function Sidebar({ items, currentPath, onNavigate }: SidebarProps) {
  return (
    <nav aria-label="Quản trị" className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-3">
      {items.map((item) => {
        const Icon = NAV_ICONS[item.key] ?? LayoutDashboard;
        const showDividerBefore = item.key === "hr";

        const content =
          item.href === null ? (
            <div className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-400">
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              <Badge variant="muted" className="rounded-md px-1.5 py-0.5 text-[10px]">
                Sắp có
              </Badge>
            </div>
          ) : (
            (() => {
              const active =
                currentPath === `${item.href}` || currentPath.startsWith(`${item.href}/`);
              return (
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors lg:min-h-0",
                    active
                      ? "bg-brand text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })()
          );

        return (
          <Fragment key={item.key}>
            {showDividerBefore && <div className="my-2 border-t border-slate-100" />}
            {content}
          </Fragment>
        );
      })}
    </nav>
  );
}
