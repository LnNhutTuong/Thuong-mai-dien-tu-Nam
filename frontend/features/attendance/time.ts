// Mọi ngày giờ chấm công hiển thị theo giờ Việt Nam, không theo giờ máy người xem.
const ZONE = "Asia/Ho_Chi_Minh";

export function todayVn(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date());
}

export function addDays(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function mondayOf(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Chủ nhật
  return addDays(day, -((weekday + 6) % 7));
}

/** "2026-12-28" -> "T2 28/12" */
export function dayLabel(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  const name = weekday === 0 ? "CN" : `T${weekday + 1}`;
  return `${name} ${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

export function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString("vi-VN", { timeZone: ZONE, hour: "2-digit", minute: "2-digit" });
}

/** ISO -> giá trị cho ô datetime-local, theo giờ Việt Nam. */
export function toInput(iso: string): string {
  return new Date(iso).toLocaleString("sv-SE", { timeZone: ZONE }).slice(0, 16).replace(" ", "T");
}

export function fromInput(value: string): string {
  return `${value}:00+07:00`;
}

/** 164 -> "2 giờ 44 phút", 45 -> "45 phút", 120 -> "2 giờ" */
export function minutesText(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (!hours) return `${minutes} phút`;
  return minutes ? `${hours} giờ ${minutes} phút` : `${hours} giờ`;
}

export function duration(from: string, to: string): string {
  const minutes = Math.floor((new Date(to).getTime() - new Date(from).getTime()) / 60000);
  return `${Math.floor(minutes / 60)} giờ ${minutes % 60} phút`;
}
