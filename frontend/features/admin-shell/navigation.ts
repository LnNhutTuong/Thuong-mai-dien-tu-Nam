import type { NavItem } from "./types";

// Thêm trang mới: đổi href từ null sang đường dẫn thật.
export const NAV_ITEMS: readonly NavItem[] = [
  { key: "dashboard", label: "Tổng quan", href: "/admin/dashboard", requiredPermission: null },
  { key: "ecom", label: "Bán hàng (P1)", href: "/admin/ecom-products", requiredPermission: "ecom:view" },
  { key: "orders", label: "Đơn hàng", href: "/admin/orders", requiredPermission: "ecom:view" },
  { key: "batch", label: "Lô sản xuất / Công thức phôi", href: "/admin/batches", requiredPermission: "batch:view" },
  { key: "warehouse", label: "Kho", href: "/admin/warehouses", requiredPermission: "warehouse:view" },
  { key: "inventory", label: "Tồn kho & Nhập kho", href: "/admin/inventory", requiredPermission: "warehouse:view" },
  { key: "products", label: "Hàng hóa", href: "/admin/products", requiredPermission: "warehouse:view" },
  { key: "hr", label: "Nhân sự", href: "/admin/hr", requiredPermission: "hr:view" },
  { key: "shifts", label: "Ca trực & công", href: "/admin/shifts", requiredPermission: "hr:view" },
  { key: "tasks", label: "Phiếu việc IoT", href: "/admin/tasks", requiredPermission: "hr:view" },
  { key: "trace", label: "Cầu nối TXNG", href: "/admin/trace", requiredPermission: "trace:view" },
  { key: "users", label: "Tài khoản & phân quyền", href: "/admin/users", requiredPermission: null, requiredRole: "super_admin" },
  { key: "audit", label: "Nhật ký thao tác", href: "/admin/audit", requiredPermission: null, requiredRole: "super_admin" },
  { key: "finance", label: "Báo cáo & Tài chính", href: null, requiredPermission: "finance:view" },
];

