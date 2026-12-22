"use client";

import { KeyRound, LogIn, Sprout } from "lucide-react";
import { useState, type FormEvent } from "react";
import { notify } from "@/shared/toast";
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
  const [otpCode, setOtpCode] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [otpError, setOtpError] = useState<string | undefined>();
  const { submit, verifyOtp, resetMfa, mfaToken, loading, redirecting, error } = useLogin();

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;

    if (mfaToken) {
      const cleaned = otpCode.trim().replace(/\s+/g, "");
      if (!/^\d{6}$/.test(cleaned)) {
        const msg = "Vui lòng nhập đủ 6 chữ số OTP từ ứng dụng Authenticator";
        setOtpError(msg);
        notify.error("Mã OTP chưa hợp lệ", msg);
        return;
      }
      setOtpError(undefined);
      if (await verifyOtp(cleaned)) {
        onSuccess();
      }
      return;
    }

    const trimmedEmail = email.trim();
    const nextEmailError = !trimmedEmail
      ? "Vui lòng nhập email"
      : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)
        ? "Email không đúng định dạng"
        : undefined;
    const nextPasswordError = !password ? "Vui lòng nhập mật khẩu" : undefined;

    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);

    if (nextEmailError || nextPasswordError) {
      notify.error("Thông tin đăng nhập chưa hợp lệ", nextEmailError ?? nextPasswordError);
      return;
    }

    const res = await submit({ email: trimmedEmail, password });
    if (res === "ok") {
      onSuccess();
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="w-full max-w-sm space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand/10 text-brand">
          <Sprout className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-base font-semibold text-slate-900">Mekong Green AI</h1>
          <p className="text-xs text-slate-500">
            {mfaToken ? "Xác thực bảo mật 2 lớp (2FA)" : "Đăng nhập trang quản trị"}
          </p>
        </div>
      </div>

      {mfaToken ? (
        <>
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Nhập mã 6 số từ ứng dụng Google Authenticator / Authy cho tài khoản{" "}
            <strong className="text-slate-900">{email}</strong>.
          </p>
          <TextField
            label="Mã xác thực 2FA (6 số)"
            inputMode="numeric"
            maxLength={6}
            placeholder="000000"
            required
            disabled={loading}
            value={otpCode}
            error={otpError}
            onChange={(e) => {
              setOtpCode(e.target.value);
              setOtpError(undefined);
            }}
          />
          {error && <Alert message={error} />}
          <Button type="submit" disabled={loading} className="w-full">
            <KeyRound className="h-4 w-4" />
            {redirecting ? "Đang chuyển vào hệ thống..." : loading ? "Đang xác thực..." : "Xác nhận OTP"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            className="w-full"
            onClick={() => {
              setOtpCode("");
              setOtpError(undefined);
              resetMfa();
            }}
          >
            Quay lại đăng nhập
          </Button>
        </>
      ) : (
        <>
          <TextField
            label="Email"
            type="email"
            placeholder="name@mekonggreenai.vn"
            required
            disabled={loading}
            value={email}
            error={emailError}
            onChange={(e) => {
              setEmail(e.target.value);
              setEmailError(undefined);
            }}
          />
          <TextField
            label="Mật khẩu"
            type="password"
            placeholder="••••••••"
            required
            disabled={loading}
            value={password}
            error={passwordError}
            onChange={(e) => {
              setPassword(e.target.value);
              setPasswordError(undefined);
            }}
          />
          {error && <Alert message={error} />}
          <Button type="submit" disabled={loading} className="w-full">
            <LogIn className="h-4 w-4" />
            {redirecting ? "Đang chuyển vào hệ thống..." : loading ? "Đang đăng nhập..." : "Đăng nhập"}
          </Button>
        </>
      )}
    </form>
  );
}
