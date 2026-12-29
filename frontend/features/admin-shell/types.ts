export interface NavItem {
  key: string;
  label: string;
  /** Đường dẫn trang. null = module chưa có trang (hiện "Sắp có"). */
  href: string | null;
  /** Quyền cần có để thấy mục này, dạng "warehouse:view". null = ai đăng nhập cũng thấy. */
  requiredPermission: string | null;
  /** Chỉ vai trò này thấy mục, kể cả khi người khác được cấp đủ quyền */
  requiredRole?: string;
}
