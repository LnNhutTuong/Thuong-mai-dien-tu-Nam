import type { PermissionAction, PermissionModule } from "./types";

/** Hàm thuần: kiểm tra danh sách quyền ("warehouse:view", ...) có chứa quyền cần không. */
export function hasPermission(
  permissions: readonly string[],
  module: PermissionModule,
  action: PermissionAction,
): boolean {
  return permissions.includes(`${module}:${action}`);
}
