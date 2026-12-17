"use client";

import { useSession } from "@/features/auth/hooks/useSession";
import { hasPermission } from "@/features/auth/permissions";
import { ProductsView } from "@/features/products/components/ProductsView";

export default function ProductsPage() {
  const { user } = useSession();
  const permissions = user?.permissions ?? [];

  if (!hasPermission(permissions, "warehouse", "view")) {
    return <p className="text-gray-500">Bạn không có quyền xem danh mục hàng hóa.</p>;
  }
  return (
    <ProductsView
      canCreate={hasPermission(permissions, "warehouse", "create")}
      canUpdate={hasPermission(permissions, "warehouse", "update")}
      canDelete={hasPermission(permissions, "warehouse", "delete")}
    />
  );
}
