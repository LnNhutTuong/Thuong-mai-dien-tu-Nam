"use client";

import { useMemo } from "react";
import { NAV_ITEMS } from "../navigation";
import type { NavItem } from "../types";

/** Lọc menu theo quyền của người dùng. */
export function useNavItems(permissions: readonly string[], role: string): NavItem[] {
  return useMemo(
    () =>
      NAV_ITEMS.filter(
        (i) =>
          (i.requiredRole === undefined || i.requiredRole === role) &&
          (i.requiredPermission === null || permissions.includes(i.requiredPermission)),
      ),
    [permissions, role],
  );
}
