"use client";

import Link from "next/link";
import type { NavItem } from "../types";

export interface SidebarProps {
  items: readonly NavItem[];
  currentPath: string;
}

export function Sidebar({ items, currentPath }: SidebarProps) {
  return (
    <nav className="space-y-1 p-3">
      {items.map((item) => {
        if (item.href === null) {
          return (
            <div key={item.key} className="flex items-center justify-between rounded px-3 py-2 text-sm text-gray-400">
              <span>{item.label}</span>
              <span className="text-xs">Sắp có</span>
            </div>
          );
        }
        const active = currentPath === item.href || currentPath.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.key}
            href={item.href}
            className={`block rounded px-3 py-2 text-sm ${active ? "bg-brand text-white" : "text-gray-700 hover:bg-gray-100"}`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
