"use client";

import { hasPermission } from "@/features/auth/permissions";
import { useSession } from "@/features/auth/hooks/useSession";
import { InventoryView } from "@/features/inventory/components/InventoryView";

export default function InventoryPage() {
  const { user } = useSession();
  const permissions = user?.permissions ?? [];
  if (!hasPermission(permissions, "warehouse", "view")) {
    return <p className="text-gray-500">Bạn không có quyền xem tồn kho.</p>;
  }
  return (
    <InventoryView
      canCreate={hasPermission(permissions, "warehouse", "create")}
      canUpdate={hasPermission(permissions, "warehouse", "update")}
      canDelete={hasPermission(permissions, "warehouse", "delete")}
    />
  );
}
