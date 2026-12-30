import type { Granularity, LotStatus } from "./types";

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 });
const oneDecimal = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

export const formatNumber = (value: number) => number.format(value);
export const formatMoney = (value: number) => `${number.format(Math.round(value))} đ`;
export const formatKg = (value: number) => `${number.format(value)} kg`;
export const formatPercent = (value: number) => `${oneDecimal.format(value)}%`;

/** Rút gọn cho trục biểu đồ: 1500000 -> "1,5 tr". */
export function formatCompact(value: number): string {
  if (value >= 1e9) return `${oneDecimal.format(value / 1e9)} tỷ`;
  if (value >= 1e6) return `${oneDecimal.format(value / 1e6)} tr`;
  if (value >= 1e3) return `${oneDecimal.format(value / 1e3)} n`;
  return number.format(value);
}

/** "2026-12-29" -> "29/12/2026" (không qua Date để khỏi lệch múi giờ). */
export function formatDay(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

export function periodLabel(iso: string, granularity: Granularity): string {
  const [year, month, day] = iso.split("-");
  return granularity === "month" ? `T${Number(month)}/${year.slice(2)}` : `${day}/${month}`;
}

export function periodTitle(iso: string, granularity: Granularity): string {
  if (granularity === "month") return `Tháng ${Number(iso.slice(5, 7))}/${iso.slice(0, 4)}`;
  return granularity === "week" ? `Tuần từ ${formatDay(iso)}` : formatDay(iso);
}

export const LOT_STATUS: Record<LotStatus, { label: string; className: string }> = {
  expired: { label: "Hết hạn", className: "bg-red-50 text-red-700 ring-red-200" },
  near_expiry: { label: "Cận date", className: "bg-amber-50 text-amber-800 ring-amber-200" },
  defective: { label: "Kho lỗi/hủy", className: "bg-slate-100 text-slate-600 ring-slate-300" },
  ok: { label: "Còn hạn", className: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
};
