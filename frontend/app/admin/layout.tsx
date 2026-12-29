"use client";

import "./admin.css";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { AdminShell } from "@/features/admin-shell/components/AdminShell";
import { NAV_ITEMS } from "@/features/admin-shell/navigation";
import { MfaSetupModal } from "@/features/auth/components/MfaSetupModal";
import { SessionProvider } from "@/features/auth/components/SessionProvider";
import { useSession } from "@/features/auth/hooks/useSession";
import { Skeleton } from "@/shared/ui/Skeleton";

function hasRouteAccess(pathname: string, permissions: readonly string[]): boolean {
  const matched = NAV_ITEMS.find(
    (item) =>
      item.href !== null &&
      (pathname === item.href || pathname.startsWith(`${item.href}/`)),
  );
  if (!matched || !matched.requiredPermission) return true;
  return permissions.includes(matched.requiredPermission);
}

function AdminGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { status, user, logout, refreshUser } = useSession();
  const [mfaOpen, setMfaOpen] = useState(false);

  const allowed = user ? hasRouteAccess(pathname, user.permissions) : true;

  useEffect(() => {
    if (status === "anonymous") {
      router.replace("/admin-login");
    } else if (status === "authenticated" && user && !allowed) {
      router.replace("/admin/dashboard");
    }
  }, [status, user, allowed, router]);

  if (status !== "authenticated" || !user || !allowed) {
    return (
      <div className="flex h-dvh bg-slate-50">
        <div className="hidden w-64 shrink-0 border-r border-slate-200 bg-white p-4 lg:block">
          <Skeleton className="mb-6 h-10 w-full" />
          <div className="space-y-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        </div>
        <div className="min-w-0 flex-1 p-3 sm:p-6">
          <Skeleton className="mb-6 h-10 w-full max-w-64" />
          <Skeleton className="h-48 w-full" />
        </div>
      </div>
    );
  }

  if (user.mfaSetupRequired) {
    return (
      <MfaSetupModal
        required
        mfaEnabled={false}
        onUpdated={refreshUser}
        onClose={() => void logout()}
      />
    );
  }

  return (
    <>
      <AdminShell
        userName={user.fullName}
        role={user.role}
        roleName={user.roleName}
        mfaEnabled={user.mfaEnabled}
        permissions={user.permissions}
        onOpenMfa={() => setMfaOpen(true)}
        onLogout={() => void logout()}
      >
        {children}
      </AdminShell>
      {mfaOpen && (
        <MfaSetupModal
          mfaEnabled={user.mfaEnabled}
          onUpdated={refreshUser}
          onClose={() => setMfaOpen(false)}
        />
      )}
    </>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <AdminGate>{children}</AdminGate>
    </SessionProvider>
  );
}
