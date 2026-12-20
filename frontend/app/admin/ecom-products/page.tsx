"use client";

import { useSession } from "@/features/auth/hooks/useSession";
import { hasPermission } from "@/features/auth/permissions";
import { EcomProductsView } from "@/features/ecom-catalog/components/EcomProductsView";

export default function EcomProductsPage() {
  const { user } = useSession();
  const permissions = user?.permissions ?? [];

  if (!hasPermission(permissions, "ecom", "view")) {
    return <p className="text-gray-500">Bạn không có quyền xem danh mục sản phẩm TMĐT.</p>;
  }
  return (
    <EcomProductsView
      canCreate={hasPermission(permissions, "ecom", "create")}
      canUpdate={hasPermission(permissions, "ecom", "update")}
      canDelete={hasPermission(permissions, "ecom", "delete")}
    />
  );
}
