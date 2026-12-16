"use client";

import { useState } from "react";
import { errorMessage } from "@/shared/http";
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
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setLoading(false);
    }
  }

  return { submit, loading, error };
}
