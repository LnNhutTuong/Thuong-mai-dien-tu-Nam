"use client";

import { useRouter } from "next/navigation";
import { LoginForm } from "@/features/auth/components/LoginForm";

export default function LoginPage() {
  const router = useRouter();

  return (
    <main className="flex min-h-dvh items-center justify-center p-3 [overflow-wrap:anywhere] sm:p-4 max-sm:[&>form]:p-4 max-sm:[&_button]:min-h-11 max-sm:[&_input]:h-11 max-sm:[&_input]:text-base">
      <LoginForm onSuccess={() => router.replace("/admin/dashboard")} />
    </main>
  );
}
