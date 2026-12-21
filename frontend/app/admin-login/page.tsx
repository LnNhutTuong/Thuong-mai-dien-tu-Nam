"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { LoginForm } from "@/features/auth/components/LoginForm";

export default function LoginPage() {
  const router = useRouter();

  useEffect(() => {
    router.prefetch("/admin/dashboard");
  }, [router]);

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <LoginForm onSuccess={() => router.replace("/admin/dashboard")} />
    </main>
  );
}
