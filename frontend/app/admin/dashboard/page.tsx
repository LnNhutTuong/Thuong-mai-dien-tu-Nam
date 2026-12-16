"use client";

import { useSession } from "@/features/auth/hooks/useSession";

export default function DashboardPage() {
  const { user } = useSession();
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold text-brand">Tổng quan</h1>
      <p>Xin chào <b>{user?.fullName}</b>.</p>
      <p className="text-sm text-gray-500">Các module Lô / Nhân sự / BI sẽ được thêm ở các tuần sau.</p>
    </div>
  );
}
