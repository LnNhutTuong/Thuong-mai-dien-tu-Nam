"use client";

import { useCallback, useEffect, useState } from "react";
import { refreshAccessToken } from "@/shared/http";
import { fetchMe, logout as logoutService, restoreSession } from "../service";
import type { SessionContextValue, SessionState } from "../types";

const SILENT_REFRESH_INTERVAL_MS = 45 * 60 * 1000;

/** Nạp phiên đăng nhập khi mở trang và tự làm mới token định kỳ. Chỉ SessionProvider dùng hook này. */
export function useSessionLoader(): SessionContextValue {
  const [state, setState] = useState<SessionState>({ status: "loading", user: null });

  useEffect(() => {
    let cancelled = false;
    restoreSession()
      .then(async (user) => {
        if (cancelled) return;
        if (!user) {
          await logoutService().catch(() => undefined);
          if (!cancelled) setState({ status: "anonymous", user: null });
          return;
        }
        setState({ status: "authenticated", user });
      })
      .catch(async () => {
        await logoutService().catch(() => undefined);
        if (!cancelled) setState({ status: "anonymous", user: null });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (state.status !== "authenticated") return;
    const timer = window.setInterval(() => {
      void refreshAccessToken();
    }, SILENT_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [state.status]);

  const logout = useCallback(async () => {
    await logoutService().catch(() => undefined);
    setState({ status: "anonymous", user: null });
  }, []);

  const refreshUser = useCallback(async () => {
    const user = await fetchMe();
    setState({ status: "authenticated", user });
  }, []);

  return { ...state, logout, refreshUser };
}
