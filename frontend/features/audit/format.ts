export function formatTime(iso: string): string {
  return new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

/** Tên tiếng Việt của các trường hay gặp; trường khác hiện nguyên tên. */
const FIELD_LABELS: Record<string, string> = {
  full_name: "Họ tên",
  email: "Email",
  phone: "Số điện thoại",
  role: "Vai trò",
  is_active: "Đang hoạt động",
  employee_id: "Mã số hồ sơ",
  user_id: "Mã số tài khoản",
  position: "Chức danh",
  status: "Trạng thái",
  name: "Tên",
  code: "Mã",
  sku: "SKU",
  note: "Ghi chú",
  quantity: "Số lượng",
  lot_code: "Mã lô tồn",
  batch_code: "Mã lô sản xuất",
  order_code: "Mã đơn",
  total_amount: "Tổng tiền",
  payment_status: "Thanh toán",
  permissions: "Quyền",
  reason: "Lý do",
};

export const fieldLabel = (key: string) => FIELD_LABELS[key] ?? key;

export function fieldValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Có" : "Không";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
