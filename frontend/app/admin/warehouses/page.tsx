"use client";

import { hasPermission } from "@/features/auth/permissions";
import { useSession } from "@/features/auth/hooks/useSession";
import { WarehousesView } from "@/features/warehouses/components/WarehousesView";

export default function WarehousesPage() {
  const { user } = useSession();
  const permissions = user?.permissions ?? [];

  if (!hasPermission(permissions, "warehouse", "view")) {
    return <p className="text-gray-500">Bạn không có quyền xem module Kho.</p>;
  }
  return (
    <WarehousesView
      canCreate={hasPermission(permissions, "warehouse", "create")}
      canUpdate={hasPermission(permissions, "warehouse", "update")}
      canDelete={hasPermission(permissions, "warehouse", "delete")}
      canExport={hasPermission(permissions, "warehouse", "export")}
    />
  );
}
