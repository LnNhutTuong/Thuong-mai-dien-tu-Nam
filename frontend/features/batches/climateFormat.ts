import type { ClimateValues } from "./climateTypes";

function range(min: number | null, max: number | null, unit: string): string | null {
  const n = (v: number) => v.toLocaleString("vi-VN");
  if (min !== null && max !== null) return `${n(min)} đến ${n(max)} ${unit}`;
  if (min !== null) return `từ ${n(min)} ${unit}`;
  if (max !== null) return `tối đa ${n(max)} ${unit}`;
  return null;
}

/** Danh sách [tên chỉ số, khoảng cho phép], bỏ qua chỉ số không điều khiển */
export function describeClimate(v: ClimateValues): [string, string][] {
  const rows: [string, string | null][] = [
    ["Nhiệt độ", range(v.temp_min, v.temp_max, "°C")],
    ["Độ ẩm", range(v.humidity_min, v.humidity_max, "%")],
    ["CO₂", v.co2_max === null ? null : `dưới ${v.co2_max.toLocaleString("vi-VN")} ppm`],
    ["Áp suất dương", range(v.pressure_min, v.pressure_max, "Pa")],
  ];
  return rows.filter((row): row is [string, string] => row[1] !== null);
}
