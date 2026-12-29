"use client";

import { hasPermission } from "@/features/auth/permissions";
import { useSession } from "@/features/auth/hooks/useSession";
import { FarmTasksView } from "@/features/farm-tasks/components/FarmTasksView";

export default function TasksPage() {
  const { user } = useSession();
  if (!hasPermission(user?.permissions ?? [], "hr", "view")) {
    return <p className="text-gray-500">Bạn không có quyền xem phiếu việc.</p>;
  }
  return <FarmTasksView />;
}
