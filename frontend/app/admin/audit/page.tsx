"use client";

import { AuditLogView } from "@/features/audit/components/AuditLogView";
import { useSession } from "@/features/auth/hooks/useSession";

export default function AuditPage() {
  const { user } = useSession();
  if (user?.role !== "super_admin") {
    return <p className="text-gray-500">Chỉ Super Admin được xem nhật ký thao tác.</p>;
  }
  return <AuditLogView />;
}
