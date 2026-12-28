"use client";

import { hasPermission } from "@/features/auth/permissions";
import { useSession } from "@/features/auth/hooks/useSession";
import { EmployeesView } from "@/features/hr/components/EmployeesView";

export default function HrPage() {
  const { user } = useSession();
  const permissions = user?.permissions ?? [];
  if (!hasPermission(permissions, "hr", "view")) {
    return <p className="text-gray-500">Bạn không có quyền xem nhân sự.</p>;
  }
  return (
    <EmployeesView
      canCreate={hasPermission(permissions, "hr", "create")}
      canUpdate={hasPermission(permissions, "hr", "update")}
      canDelete={hasPermission(permissions, "hr", "delete")}
    />
  );
}
