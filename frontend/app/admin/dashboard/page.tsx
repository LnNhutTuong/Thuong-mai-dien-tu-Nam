"use client";

import { Warehouse } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSession } from "@/features/auth/hooks/useSession";
import { hasPermission } from "@/features/auth/permissions";
import { StockAlertsCard } from "@/features/inventory/components/StockAlertsCard";
import { Skeleton } from "@/shared/ui/Skeleton";

// Thư viện biểu đồ khá nặng, chỉ tải cho người xem được số liệu
const DashboardView = dynamic(
  () => import("@/features/dashboard/components/DashboardView").then((m) => m.DashboardView),
  { ssr: false, loading: () => <Skeleton className="h-96 w-full" /> },
);

export default function DashboardPage() {
  const { user } = useSession();
  const permissions = user?.permissions ?? [];
  const seesReports = (["finance", "warehouse", "batch"] as const).some((m) => hasPermission(permissions, m, "view"));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Tổng quan</h1>
        <p className="mt-1 text-sm text-slate-500">
          Xin chào <span className="font-medium text-slate-800">{user?.fullName}</span>.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
        <Link
          href="/admin/warehouses"
          className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-slate-300"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 transition-colors group-hover:bg-brand/10 group-hover:text-brand">
              <Warehouse className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Kho & Vị trí kệ</h2>
              <p className="text-xs text-slate-500">Quản lý danh mục kho và vị trí lưu trữ</p>
            </div>
          </div>
        </Link>
        {hasPermission(permissions, "warehouse", "view") && <StockAlertsCard />}
      </div>

      {seesReports && <DashboardView />}
    </div>
  );
}
