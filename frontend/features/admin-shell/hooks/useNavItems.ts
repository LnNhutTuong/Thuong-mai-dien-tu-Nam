"use client";

import { useMemo } from "react";
import { NAV_ITEMS } from "../navigation";
import type { NavItem } from "../types";

/** Lọc menu theo quyền của người dùng. */
export function useNavItems(permissions: readonly string[]): NavItem[] {
  return useMemo(
    () => NAV_ITEMS.filter((i) => i.requiredPermission === null || permissions.includes(i.requiredPermission)),
    [permissions],
  );
}
