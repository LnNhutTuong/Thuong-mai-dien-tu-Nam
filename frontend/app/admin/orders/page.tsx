"use client";

import { hasPermission } from "@/features/auth/permissions";
import { useSession } from "@/features/auth/hooks/useSession";
import { OrdersView } from "@/features/orders/components/OrdersView";

export default function OrdersPage() {
  const { user } = useSession();
  const permissions = user?.permissions ?? [];
  if (!hasPermission(permissions, "ecom", "view")) {
    return <p className="text-gray-500">Bạn không có quyền xem đơn hàng.</p>;
  }
  return (
    <OrdersView
      canCreate={hasPermission(permissions, "ecom", "create")}
      canUpdate={hasPermission(permissions, "ecom", "update")}
      canDelete={hasPermission(permissions, "ecom", "delete")}
      canApprove={hasPermission(permissions, "ecom", "approve")}
      // thủ kho chỉ được xem đơn nhưng là người quét mã khi lấy hàng
      canScan={
        hasPermission(permissions, "warehouse", "update") || hasPermission(permissions, "ecom", "update")
      }
    />
  );
}
