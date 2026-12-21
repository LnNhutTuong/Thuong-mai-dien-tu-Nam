"use client";

import { hasPermission } from "@/features/auth/permissions";
import { useSession } from "@/features/auth/hooks/useSession";
import { BatchesWorkspaceView } from "@/features/batches/components/BatchesWorkspaceView";

export default function BatchesPage() {
  const { user } = useSession();
  const permissions = user?.permissions ?? [];
  if (!hasPermission(permissions, "batch", "view")) return <p className="text-gray-500">Bạn không có quyền xem module sản xuất.</p>;
  return <BatchesWorkspaceView
    canCreate={hasPermission(permissions, "batch", "create")}
    canUpdate={hasPermission(permissions, "batch", "update")}
    canDelete={hasPermission(permissions, "batch", "delete")}
  />;
}
