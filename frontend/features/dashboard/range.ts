import type { DateRange } from "./types";

export type PresetKey = "7d" | "30d" | "90d" | "month" | "year";

export const PRESETS: readonly { key: PresetKey; label: string }[] = [
  { key: "7d", label: "7 ngày" },
  { key: "30d", label: "30 ngày" },
  { key: "90d", label: "90 ngày" },
  { key: "month", label: "Tháng này" },
  { key: "year", label: "Năm nay" },
];

/** Ngày hôm nay theo giờ Việt Nam, dạng yyyy-mm-dd. */
export function todayVn(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
}

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function presetRange(key: PresetKey, today = todayVn()): DateRange {
  if (key === "month") return { from: `${today.slice(0, 7)}-01`, to: today };
  if (key === "year") return { from: `${today.slice(0, 4)}-01-01`, to: today };
  return { from: addDays(today, 1 - Number.parseInt(key, 10)), to: today };
}
