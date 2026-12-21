"use client";

import { useRef, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { login } from "../service";
import type { LoginInput } from "../types";

export interface UseLogin {
  submit: (input: LoginInput) => Promise<boolean>;
  loading: boolean;
  redirecting: boolean;
  error: string | null;
}

export function useLogin(): UseLogin {
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  async function submit(input: LoginInput): Promise<boolean> {
    if (inFlightRef.current) return false;
    inFlightRef.current = true;
    setLoading(true);
    setError(null);
    try {
      await login(input);
      setRedirecting(true);
      notify.success("Đăng nhập thành công");
      return true;
    } catch (err) {
      inFlightRef.current = false;
      setLoading(false);
      const msg = errorMessage(err);
      setError(msg);
      notify.error("Đăng nhập thất bại", msg);
      return false;
    }
  }

  return { submit, loading: loading || redirecting, redirecting, error };
}
