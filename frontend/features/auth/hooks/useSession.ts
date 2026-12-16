"use client";

import { useContext } from "react";
import { SessionContext } from "../context";
import type { SessionContextValue } from "../types";

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession phải nằm trong <SessionProvider>");
  return value;
}
