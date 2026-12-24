"use client";

import { Activity, Droplets, Gauge, ShieldCheck, Thermometer, Wind } from "lucide-react";
import { useLiveIotTicker } from "../hooks/useLiveIotTicker";
import type { LiveTicker, TickerMetric } from "../types";

const STATUS_META: Record<
  LiveTicker["status"],
  { label: string; dotClass: string; badgeClass: string }
> = {
  live: {
    label: "SCADA Trực tiếp",
    dotClass: "bg-emerald-400 animate-pulse",
    badgeClass: "border-emerald-400/40 bg-emerald-950/60 text-emerald-200",
  },
  cached: {
    label: "SCADA Trực tiếp",
    dotClass: "bg-emerald-400 animate-pulse",
    badgeClass: "border-emerald-400/40 bg-emerald-950/60 text-emerald-200",
  },
  stale: {
    label: "Số liệu gần nhất",
    dotClass: "bg-amber-300",
    badgeClass: "border-amber-300/40 bg-amber-950/60 text-amber-200",
  },
  unavailable: {
    label: "SCADA tạm gián đoạn",
    dotClass: "bg-stone-400",
    badgeClass: "border-stone-400/40 bg-stone-900/60 text-stone-200",
  },
};

function formatMetricValue(m: TickerMetric, prefixPlus = false): string {
  if (m.value === null || m.value === undefined) return "—";
  const sign = prefixPlus && m.value > 0 ? "+" : "";
  return `${sign}${m.value} ${m.unit}`;
}

export function LiveIotTicker() {
  const { ticker, loading } = useLiveIotTicker();

  const statusKey = ticker?.status ?? "unavailable";
  const meta = STATUS_META[statusKey];

  const items = [
    {
      key: "temperature",
      label: ticker?.temperature.label ?? "Nhiệt độ",
      value: ticker ? formatMetricValue(ticker.temperature) : "—",
      icon: Thermometer,
    },
    {
      key: "humidity",
      label: ticker?.humidity.label ?? "Độ ẩm",
      value: ticker ? formatMetricValue(ticker.humidity) : "—",
      icon: Droplets,
    },
    {
      key: "co2",
      label: ticker?.co2.label ?? "CO₂",
      value: ticker ? formatMetricValue(ticker.co2) : "—",
      icon: Wind,
    },
    {
      key: "hepa",
      label: ticker?.hepaPressure.label ?? "Áp suất HEPA",
      value: ticker ? formatMetricValue(ticker.hepaPressure, true) : "—",
      icon: Gauge,
    },
    {
      key: "ai",
      label: ticker?.aiCleanMold.label ?? "AI Sạch mốc",
      value: ticker ? formatMetricValue(ticker.aiCleanMold) : "—",
      icon: ShieldCheck,
    },
  ];

  return (
    <section
      id="home-iot-ticker"
      aria-label="Chỉ số vi khí hậu nhà nấm IoT SCADA"
      className="border-y border-amber-200/20 bg-[#3B100C] text-amber-50"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            title={ticker?.message ?? undefined}
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${meta.badgeClass}`}
          >
            <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
            {loading ? "Đang kết nối SCADA..." : meta.label}
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-100">
            <Activity className="h-3.5 w-3.5 text-amber-300" />
            Vi khí hậu nhà nấm công nghệ cao
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center lg:gap-3">
          {items.map(({ key, label, value, icon: Icon }) => (
            <div
              key={key}
              className="flex items-center gap-2.5 rounded-2xl border border-amber-200/20 bg-[#2A0A07] px-4 py-2.5 shadow-sm"
            >
              <Icon className="h-4 w-4 shrink-0 text-amber-300" />
              <div className="min-w-0">
                <div className="text-[11px] font-medium uppercase tracking-wide text-amber-200">
                  {label}
                </div>
                <div className="text-sm font-bold tabular-nums text-white">{value}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
