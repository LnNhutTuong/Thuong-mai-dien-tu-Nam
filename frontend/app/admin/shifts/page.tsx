"use client";

import { hasPermission } from "@/features/auth/permissions";
import { useSession } from "@/features/auth/hooks/useSession";
import { ShiftsView } from "@/features/attendance/components/ShiftsView";

export default function ShiftsPage() {
  const { user } = useSession();
  if (!hasPermission(user?.permissions ?? [], "hr", "view")) {
    return <p className="text-gray-500">Bạn không có quyền xem lịch ca.</p>;
  }
  return <ShiftsView />;
}
