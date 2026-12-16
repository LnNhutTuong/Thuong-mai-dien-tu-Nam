"use client";

import { useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { login } from "../service";
import type { LoginInput } from "../types";

export interface UseLogin {
  submit: (input: LoginInput) => Promise<boolean>;
  loading: boolean;
  error: string | null;
}

export function useLogin(): UseLogin {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(input: LoginInput): Promise<boolean> {
    setLoading(true);
    setError(null);
    try {
      await login(input);
      notify.success("Đăng nhập thành công");
      return true;
    } catch (err) {
      const msg = errorMessage(err);
      setError(msg);
      notify.error("Đăng nhập thất bại", msg);
      return false;
    } finally {
      setLoading(false);
    }
  }

  return { submit, loading, error };
}
