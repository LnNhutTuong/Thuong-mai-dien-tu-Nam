"use client";

import { useCallback, useEffect, useState } from "react";
import { logout as logoutService, restoreSession } from "../service";
import type { SessionContextValue, SessionState } from "../types";

/** Nạp phiên đăng nhập khi mở trang. Chỉ SessionProvider dùng hook này. */
export function useSessionLoader(): SessionContextValue {
  const [state, setState] = useState<SessionState>({ status: "loading", user: null });

  useEffect(() => {
    let cancelled = false;
    restoreSession()
      .then((user) => {
        if (!cancelled) setState(user ? { status: "authenticated", user } : { status: "anonymous", user: null });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "anonymous", user: null });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const logout = useCallback(async () => {
    await logoutService().catch(() => undefined);
    setState({ status: "anonymous", user: null });
  }, []);

  return { ...state, logout };
}
