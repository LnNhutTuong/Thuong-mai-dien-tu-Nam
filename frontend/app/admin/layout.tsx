"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { AdminShell } from "@/features/admin-shell/components/AdminShell";
import { SessionProvider } from "@/features/auth/components/SessionProvider";
import { useSession } from "@/features/auth/hooks/useSession";

function AdminGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { status, user, logout } = useSession();

  useEffect(() => {
    if (status === "anonymous") router.replace("/admin-login");
  }, [status, router]);

  if (status !== "authenticated" || !user) return <p className="p-6 text-gray-500">Đang tải...</p>;

  return (
    <AdminShell userName={user.fullName} roleName={user.roleName} permissions={user.permissions} onLogout={() => void logout()}>
      {children}
    </AdminShell>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <AdminGate>{children}</AdminGate>
    </SessionProvider>
  );
}
