import {
  AlarmClock,
  Bell,
  Biohazard,
  Clock3,
  Droplet,
  Droplets,
  Gauge,
  Hourglass,
  Thermometer,
  Wind,
  type LucideIcon,
} from "lucide-react";
import type { Level } from "../format";
import type { AlertType } from "../types";

export const ALERT_ICONS: Record<AlertType, LucideIcon> = {
  co2_high: Wind,
  ro_water_low: Droplet,
  mold_detected: Biohazard,
  temperature_abnormal: Thermometer,
  humidity_abnormal: Droplets,
  pressure_low: Gauge,
  other: Bell,
};

export interface LevelStyle {
  label: string;
  hint: string;
  icon: LucideIcon;
  /** Nền và vạch màu bên trái của phiếu */
  card: string;
  /** Ô chứa biểu tượng loại cảnh báo */
  tile: string;
  /** Nhãn đếm ngược */
  pill: string;
  text: string;
}

/** Màu chỉ dùng để nói hạn xử lý: đỏ = quá hạn, vàng cam = sắp tới hạn, xám = còn thời gian. */
export const LEVELS: Record<Level, LevelStyle> = {
  overdue: {
    label: "Quá hạn",
    hint: "xử lý trước",
    icon: AlarmClock,
    card: "border-red-200 border-l-red-600 bg-red-50",
    tile: "bg-red-600 text-white",
    pill: "bg-red-600 text-white",
    text: "text-red-700",
  },
  soon: {
    label: "Sắp tới hạn",
    hint: "còn dưới 30 phút",
    icon: Hourglass,
    card: "border-amber-200 border-l-amber-500 bg-amber-50",
    tile: "bg-amber-400 text-amber-950",
    pill: "bg-amber-400 text-amber-950",
    text: "text-amber-800",
  },
  later: {
    label: "Còn thời gian",
    hint: "trên 30 phút",
    icon: Clock3,
    card: "border-slate-200 border-l-slate-300 bg-white",
    tile: "bg-slate-100 text-slate-600",
    pill: "bg-slate-100 text-slate-700",
    text: "text-slate-700",
  },
};

export const LEVEL_ORDER: readonly Level[] = ["overdue", "soon", "later"];
