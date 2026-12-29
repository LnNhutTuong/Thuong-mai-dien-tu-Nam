"use client";

import { useSession } from "@/features/auth/hooks/useSession";
import { UsersView } from "@/features/users/components/UsersView";

export default function UsersPage() {
  const { user } = useSession();
  if (user?.role !== "super_admin") {
    return <p className="text-gray-500">Chỉ Super Admin được quản lý tài khoản.</p>;
  }
  return <UsersView currentUserId={user.id} />;
}
