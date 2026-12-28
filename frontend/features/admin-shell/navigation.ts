import type { NavItem } from "./types";

// Thêm trang mới: đổi href từ null sang đường dẫn thật.
export const NAV_ITEMS: readonly NavItem[] = [
  { key: "dashboard", label: "Tổng quan", href: "/admin/dashboard", requiredPermission: null },
  { key: "ecom", label: "Bán hàng (P1)", href: "/admin/ecom-products", requiredPermission: "ecom:view" },
  { key: "orders", label: "Đơn hàng", href: "/admin/orders", requiredPermission: "ecom:view" },
  { key: "batch", label: "Lô sản xuất / Công thức phôi", href: "/admin/batches", requiredPermission: "batch:view" },
  { key: "warehouse", label: "Kho WMS", href: "/admin/warehouses", requiredPermission: "warehouse:view" },
  { key: "inventory", label: "Tồn kho & Nhập kho", href: "/admin/inventory", requiredPermission: "warehouse:view" },
  { key: "products", label: "Hàng hóa", href: "/admin/products", requiredPermission: "warehouse:view" },
  { key: "hr", label: "Nhân sự", href: "/admin/hr", requiredPermission: "hr:view" },
  { key: "shifts", label: "Ca trực & công", href: "/admin/shifts", requiredPermission: "hr:view" },
  { key: "checkin", label: "Chấm công của tôi", href: "/check-in", requiredPermission: null },
  { key: "trace", label: "Cầu nối TXNG", href: null, requiredPermission: "trace:view" },
  { key: "finance", label: "Báo cáo & Tài chính", href: null, requiredPermission: "finance:view" },
];

