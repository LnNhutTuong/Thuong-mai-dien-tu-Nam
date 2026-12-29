"use client";

import { ChevronDown, LogOut, ScanLine, ShieldCheck, Sprout, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, type ReactNode } from "react";
import { Badge } from "@/shared/ui/Badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/shared/ui/Breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/DropdownMenu";
import { useNavItems } from "../hooks/useNavItems";
import { MobileNav } from "./MobileNav";
import { Sidebar } from "./Sidebar";

export interface AdminShellProps {
  userName: string;
  role: string;
  roleName: string;
  mfaEnabled?: boolean;
  permissions: readonly string[];
  onOpenMfa?: () => void;
  onLogout: () => void;
  children: ReactNode;
}

interface Crumb {
  label: string;
  href?: string;
}

function getBreadcrumbs(pathname: string, currentLabel?: string): Crumb[] {
  if (pathname.startsWith("/admin/warehouses")) {
    return [
      { label: "Kho", href: "/admin/warehouses" },
      { label: "Kho & vị trí kệ" },
    ];
  }
  if (pathname.startsWith("/admin/orders")) {
    return [
      { label: "Bán hàng", href: "/admin/orders" },
      { label: "Đơn hàng" },
    ];
  }
  if (pathname.startsWith("/admin/inventory")) {
    return [
      { label: "Kho", href: "/admin/warehouses" },
      { label: "Tồn kho & Nhập kho" },
    ];
  }
  if (pathname.startsWith("/admin/products")) {
    return [
      { label: "Hàng hóa", href: "/admin/products" },
      { label: "Danh mục & Sản phẩm" },
    ];
  }
  if (pathname.startsWith("/admin/batches")) {
    return [
      { label: "Sản xuất", href: "/admin/batches" },
      { label: "Sản xuất lô & Công thức phôi" },
    ];
  }
  if (pathname.startsWith("/admin/hr")) {
    return [{ label: "Nhân sự", href: "/admin/hr" }, { label: "Hồ sơ & chứng chỉ" }];
  }
  if (pathname.startsWith("/admin/shifts")) {
    return [{ label: "Nhân sự", href: "/admin/hr" }, { label: "Ca trực & chấm công" }];
  }
  if (pathname.startsWith("/admin/users")) {
    return [{ label: "Hệ thống" }, { label: "Tài khoản & phân quyền" }];
  }
  if (pathname.startsWith("/admin/audit")) {
    return [{ label: "Hệ thống" }, { label: "Nhật ký thao tác" }];
  }
  if (pathname.startsWith("/admin/dashboard")) {
    return [{ label: "Tổng quan" }];
  }
  return [{ label: currentLabel ?? "Hệ thống" }];
}

export function AdminShell({
  userName,
  role,
  roleName,
  mfaEnabled,
  permissions,
  onOpenMfa,
  onLogout,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const items = useNavItems(permissions, role);
  const crumbs = getBreadcrumbs(pathname, items.find((item) => item.href === pathname)?.label);

  return (
    <div className="flex h-dvh overflow-hidden bg-slate-50">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-slate-200 px-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/10 text-brand">
            <Sprout className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold text-slate-900">Mekong Green AI</div>
            <div className="text-[11px] text-slate-500">Hệ thống ERP / WMS</div>
          </div>
        </div>
        <Sidebar items={items} currentPath={pathname} />
        <div className="border-t border-slate-200 p-3">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <div className="leading-tight">
              <div className="text-xs font-semibold text-slate-800">© Mekong Green AI</div>
              <div className="text-[11px] text-slate-500">Hệ thống ERP / WMS</div>
            </div>
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
          </div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 sm:px-5 lg:px-6">
          <MobileNav items={items} currentPath={pathname} />
          <Breadcrumb className="min-w-0 flex-1">
            <BreadcrumbList>
              {crumbs.map((crumb, index) => {
                const isLast = index === crumbs.length - 1;
                return (
                  <Fragment key={crumb.label}>
                    {index > 0 && <BreadcrumbSeparator className="hidden sm:block" />}
                    <BreadcrumbItem className={isLast ? "min-w-0" : "hidden sm:inline-flex"}>
                      {isLast || !crumb.href ? (
                        <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                      ) : (
                        <BreadcrumbLink asChild>
                          <Link href={crumb.href}>{crumb.label}</Link>
                        </BreadcrumbLink>
                      )}
                    </BreadcrumbItem>
                  </Fragment>
                );
              })}
            </BreadcrumbList>
          </Breadcrumb>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`Tài khoản ${userName}, ${roleName}`}
                className="flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white py-1 pl-1.5 pr-2.5 text-sm transition-colors sm:gap-2.5 lg:min-h-0 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                  <User className="h-3.5 w-3.5" />
                </div>
                <span className="hidden max-w-40 truncate font-medium text-slate-900 md:block">{userName}</span>
                <Badge variant="brand" className="hidden lg:inline-flex">{roleName}</Badge>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="break-words font-normal">
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium leading-none text-slate-900">{userName}</p>
                  <p className="text-xs leading-none text-slate-500">{roleName}</p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/check-in">
                  <ScanLine className="h-4 w-4 text-slate-500" />
                  <span>Chấm công của tôi</span>
                </Link>
              </DropdownMenuItem>
              {onOpenMfa && (
                <DropdownMenuItem onClick={onOpenMfa}>
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span className="flex-1">Bảo mật 2FA</span>
                  <span className="text-[11px] text-slate-500">
                    {mfaEnabled ? "Đã bật" : "Chưa bật"}
                  </span>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={onLogout}
                className="text-red-600 focus:bg-red-50 focus:text-red-700"
              >
                <LogOut className="h-4 w-4" />
                <span>Đăng xuất</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <div key={pathname} className="min-h-0 flex-1 overflow-y-auto">
          <main className="admin-surface mx-auto w-full max-w-[1400px] break-words p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5 lg:p-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
