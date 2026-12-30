"use client";

import { hasPermission } from "@/features/auth/permissions";
import { useSession } from "@/features/auth/hooks/useSession";
import { TraceView } from "@/features/trace-bridge/components/TraceView";

export default function TracePage() {
  const { user } = useSession();
  if (!hasPermission(user?.permissions ?? [], "trace", "view")) {
    return <p className="text-gray-500">Bạn không có quyền xem dữ liệu truy xuất.</p>;
  }
  return <TraceView />;
}
