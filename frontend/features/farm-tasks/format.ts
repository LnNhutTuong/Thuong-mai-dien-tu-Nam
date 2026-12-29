const TIME = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  hour: "2-digit",
  minute: "2-digit",
  day: "2-digit",
  month: "2-digit",
});

export const formatTime = (iso: string): string => TIME.format(new Date(iso));

/** 75 phút -> "1 giờ 15 phút"; từ một ngày trở lên chỉ ghi ngày và giờ. */
export function formatDuration(ms: number): string {
  const minutes = Math.max(1, Math.round(Math.abs(ms) / 60000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  if (days) return hours ? `${days} ngày ${hours} giờ` : `${days} ngày`;
  if (hours) return rest ? `${hours} giờ ${rest} phút` : `${hours} giờ`;
  return `${rest} phút`;
}

export type Level = "overdue" | "soon" | "later";

const SOON_MS = 30 * 60_000;

/** Mức theo hạn xử lý. Phiếu khẩn luôn ít nhất là "sắp tới hạn", kể cả khi giờ máy người xem lệch. */
export function levelOf(dueAt: string, urgent: boolean, now: number): Level {
  const left = new Date(dueAt).getTime() - now;
  if (left < 0) return "overdue";
  return urgent || left <= SOON_MS ? "soon" : "later";
}

const NUMBER = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

export const formatReading = (value: number | null, unit: string | null): string =>
  value === null ? "" : `${NUMBER.format(value)}${unit ? ` ${unit}` : ""}`;
