"use client";

import type { ReactNode } from "react";
import { SessionContext } from "../context";
import { useSessionLoader } from "../hooks/useSessionLoader";

export interface SessionProviderProps {
  children: ReactNode;
}

export function SessionProvider({ children }: SessionProviderProps) {
  const session = useSessionLoader();
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}
