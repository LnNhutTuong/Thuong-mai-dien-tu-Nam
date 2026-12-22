"use client";

import { useRef, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { login, verifyMfaLogin } from "../service";
import type { LoginInput } from "../types";

export interface UseLogin {
  submit: (input: LoginInput) => Promise<"ok" | "mfa" | "error">;
  verifyOtp: (code: string) => Promise<boolean>;
  resetMfa: () => void;
  mfaToken: string | null;
  loading: boolean;
  redirecting: boolean;
  error: string | null;
}

export function useLogin(): UseLogin {
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  async function submit(input: LoginInput): Promise<"ok" | "mfa" | "error"> {
    if (inFlightRef.current) return "error";
    inFlightRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const res = await login(input);
      if (res.mfaRequired && res.mfaToken) {
        inFlightRef.current = false;
        setLoading(false);
        setMfaToken(res.mfaToken);
        return "mfa";
      }
      setRedirecting(true);
      notify.success("Đăng nhập thành công");
      return "ok";
    } catch (err) {
      inFlightRef.current = false;
      setLoading(false);
      const msg = errorMessage(err);
      setError(msg);
      notify.error("Đăng nhập thất bại", msg);
      return "error";
    }
  }

  async function verifyOtp(code: string): Promise<boolean> {
    if (!mfaToken || inFlightRef.current) return false;
    inFlightRef.current = true;
    setLoading(true);
    setError(null);
    try {
      await verifyMfaLogin(mfaToken, code);
      setRedirecting(true);
      notify.success("Xác thực 2FA thành công");
      return true;
    } catch (err) {
      inFlightRef.current = false;
      setLoading(false);
      const msg = errorMessage(err);
      setError(msg);
      notify.error("Xác thực 2FA thất bại", msg);
      return false;
    }
  }

  function resetMfa() {
    inFlightRef.current = false;
    setLoading(false);
    setMfaToken(null);
    setError(null);
  }

  return {
    submit,
    verifyOtp,
    resetMfa,
    mfaToken,
    loading: loading || redirecting,
    redirecting,
    error,
  };
}
