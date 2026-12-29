"use client";

import { Banknote, type LucideIcon, PackageCheck, ShieldCheck, Sprout, Sun } from "lucide-react";
import { useMemo } from "react";
import { formatKg, formatMoney, formatNumber, formatPercent } from "../format";
import type { Dashboard, Revenue } from "../types";
import { Sparkline } from "./charts/Sparkline";
import { CHART_COLORS } from "./charts/theme";

interface Kpi {
  label: string;
  value: string;
  hint: string;
  extra?: { text: string; className: string };
  icon: LucideIcon;
  tone: string;
  trend?: { values: number[]; color: string };
}

/** Cộng dồn theo kỳ: điểm cuối đúng bằng số trong ô, không lên xuống như điện tâm đồ. */
function running(values: number[]): number[] {
  let sum = 0;
  return values.map((value) => (sum += value));
}

function change(revenue: Revenue): Kpi["extra"] {
  if (revenue.previousTotal <= 0) return { text: "Kỳ trước: 0 đ", className: "text-slate-500" };
  const percent = ((revenue.total - revenue.previousTotal) / revenue.previousTotal) * 100;
  const arrow = percent > 0 ? "▲" : percent < 0 ? "▼" : "";
  const size = percent > 999 ? "hơn 10 lần" : formatPercent(Math.abs(percent));
  return {
    text: `${arrow} ${size} so với kỳ trước`,
    className: percent < 0 ? "text-red-600" : percent > 0 ? "text-emerald-700" : "text-slate-500",
  };
}

export function kpisOf({ revenue, harvest, cleanRate }: Dashboard): Kpi[] {
  const items: Kpi[] = [];
  if (revenue) {
    items.push(
      {
        label: "Doanh thu",
        value: formatMoney(revenue.total),
        hint: `Tiền hàng của đơn đã xuất kho, không gồm phí vận chuyển. Kỳ trước: ${formatMoney(revenue.previousTotal)}`,
        extra: change(revenue),
        icon: Banknote,
        tone: "bg-emerald-50 text-emerald-700",
        trend: { values: running(revenue.series.map((p) => p.b2c + p.b2b)), color: CHART_COLORS.b2c },
      },
      {
        label: "Đơn đã xuất kho",
        value: formatNumber(revenue.orderCount),
        hint: "Đơn đang giao và đã hoàn thành. Đơn hủy hoặc hoàn không tính",
        icon: PackageCheck,
        tone: "bg-slate-100 text-slate-600",
      },
    );
  }
  if (harvest) {
    items.push(
      {
        label: "Nấm tươi thu hoạch",
        value: formatKg(harvest.freshKg),
        hint: "Theo ngày ghi phiếu hái",
        icon: Sprout,
        tone: "bg-teal-50 text-teal-700",
        trend: { values: running(harvest.series.map((p) => p.freshKg)), color: CHART_COLORS.fresh },
      },
      {
        label: "Nấm khô",
        value: formatKg(harvest.dryKg),
        hint: "Theo ngày bắt đầu mẻ sấy",
        icon: Sun,
        tone: "bg-amber-50 text-amber-700",
        trend: { values: running(harvest.series.map((p) => p.dryKg)), color: CHART_COLORS.dry },
      },
    );
  }
  if (cleanRate) {
    items.push({
      label: "Tỷ lệ sạch mốc",
      value: cleanRate.cleanPercent === null ? "—" : formatPercent(cleanRate.cleanPercent),
      hint: "Bịch không bị loại trên tổng số bịch của các lô đang nuôi trong kỳ",
      extra: {
        text: `${formatNumber(cleanRate.rejectedBagCount)} / ${formatNumber(cleanRate.bagCount)} bịch bị loại`,
        className: "text-slate-500",
      },
      icon: ShieldCheck,
      tone:
        cleanRate.cleanPercent !== null && 100 - cleanRate.cleanPercent > cleanRate.lossWarningPercent
          ? "bg-amber-50 text-amber-700"
          : "bg-emerald-50 text-emerald-700",
    });
  }
  return items;
}

export function KpiStrip({ data }: { data: Dashboard }) {
  // giữ nguyên mảng khi số không đổi, để đường xu hướng không vẽ lại lúc bấm nút
  const items = useMemo(() => kpisOf(data), [data]);
  if (items.length === 0) return null;
  return (
    <dl className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))]">
      {items.map(({ icon: Icon, ...item }) => (
        <div key={item.label} className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm" title={item.hint}>
          <dt className="flex items-center gap-2 text-xs text-slate-500">
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${item.tone}`} aria-hidden>
              <Icon className="h-4 w-4" />
            </span>
            {item.label}
          </dt>
          <dd className="mt-2 text-xl font-semibold [overflow-wrap:anywhere] 2xl:text-2xl tabular-nums tracking-tight text-slate-900">{item.value}</dd>
          {item.extra && <dd className={`mt-0.5 text-xs ${item.extra.className}`}>{item.extra.text}</dd>}
          {item.trend && (
            <dd className="mt-1">
              <Sparkline values={item.trend.values} color={item.trend.color} />
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}
