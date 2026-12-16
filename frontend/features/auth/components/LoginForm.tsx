"use client";

import { LogIn, Sprout } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { TextField } from "@/shared/ui/TextField";
import { useLogin } from "../hooks/useLogin";

export interface LoginFormProps {
  onSuccess: () => void;
}

export function LoginForm({ onSuccess }: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { submit, loading, error } = useLogin();

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (await submit({ email, password })) onSuccess();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-w-sm space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand/10 text-brand">
          <Sprout className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-base font-semibold text-slate-900">Mekong Green AI</h1>
          <p className="text-xs text-slate-500">Đăng nhập trang quản trị</p>
        </div>
      </div>
      <TextField
        label="Email"
        type="email"
        placeholder="name@mekonggreenai.vn"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <TextField
        label="Mật khẩu"
        type="password"
        placeholder="••••••••"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {error && <Alert message={error} />}
      <Button type="submit" disabled={loading} className="w-full">
        <LogIn className="h-4 w-4" />
        {loading ? "Đang đăng nhập..." : "Đăng nhập"}
      </Button>
    </form>
  );
}
