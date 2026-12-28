"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LoginForm } from "@/features/auth/components/LoginForm";
import { SessionProvider } from "@/features/auth/components/SessionProvider";
import { useSession } from "@/features/auth/hooks/useSession";
import { CheckInView } from "@/features/attendance/components/CheckInView";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";

// Trang mở trên điện thoại khi quét QR ở cửa, nên đứng ngoài khung trang quản trị (không có thanh bên).
function CheckInGate() {
  const { status, user, logout, refreshUser } = useSession();
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => setToken(new URLSearchParams(window.location.search).get("t")), []);

  if (status === "loading") return <p className="text-center text-sm text-slate-500">Đang tải...</p>;
  if (status === "anonymous" || !user) {
    return (
      <div className="flex justify-center">
        <LoginForm onSuccess={() => void refreshUser()} />
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-2">
        <Link href="/admin/dashboard" className="text-sm font-medium text-brand underline-offset-2 hover:underline">
          Trang quản trị
        </Link>
        <Button variant="neutral" size="sm" onClick={() => void logout()}>
          Đăng xuất
        </Button>
      </header>
      {user.mfaSetupRequired ? (
        <Alert message="Tài khoản này bắt buộc bật 2FA. Vào trang quản trị để bật rồi quét lại mã." />
      ) : (
        <CheckInView token={token} />
      )}
    </div>
  );
}

export default function CheckInPage() {
  return (
    <SessionProvider>
      <main className="mx-auto min-h-screen w-full max-w-md p-4">
        <h1 className="mb-3 text-lg font-semibold text-slate-900">Chấm công · Mekong Green AI</h1>
        <CheckInGate />
      </main>
    </SessionProvider>
  );
}
