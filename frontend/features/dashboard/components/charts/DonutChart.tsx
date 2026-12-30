"use client";

import { useMemo, useState } from "react";
import { Pie, PieChart, ResponsiveContainer, Sector } from "recharts";
import { formatPercent } from "../../format";
import { ANIMATION_MS } from "./theme";

export interface DonutSegment {
  key: string;
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  segments: readonly DonutSegment[];
  totalLabel: string;
  formatValue: (value: number) => string;
  /** Số ở giữa vòng cần ngắn hơn số trong chú giải (ví dụ tiền). */
  formatCenter?: (value: number) => string;
  emptyText: string;
}

export function DonutChart({ segments, totalLabel, formatValue, formatCenter = formatValue, emptyText }: DonutChartProps) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const data = useMemo(() => segments.filter((s) => s.value > 0).map((s) => ({ ...s, fill: s.color })), [segments]);
  const total = data.reduce((sum, s) => sum + s.value, 0);

  if (total <= 0) return <p className="py-10 text-center text-sm text-slate-500">{emptyText}</p>;

  const active = data.find((s) => s.key === activeKey);
  const share = (value: number) => formatPercent((value / total) * 100);

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
      <div className="relative h-44 w-44 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="label"
              innerRadius="70%"
              outerRadius="94%"
              startAngle={90}
              endAngle={-270}
              paddingAngle={data.length > 1 ? 2 : 0}
              cornerRadius={4}
              stroke="none"
              animationDuration={ANIMATION_MS}
              onMouseEnter={(_, index) => setActiveKey(data[Number(index)]?.key ?? null)}
              onMouseLeave={() => setActiveKey(null)}
              shape={({ key, ...props }) => (
                <Sector
                  key={key}
                  {...props}
                  outerRadius={Number(props.outerRadius) + (key === activeKey ? 5 : 0)}
                  opacity={activeKey && key !== activeKey ? 0.35 : 1}
                />
              )}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xl font-semibold tabular-nums text-slate-900">
            {formatCenter(active ? active.value : total)}
          </span>
          <span className="max-w-24 text-xs text-slate-500">{active ? active.label : totalLabel}</span>
        </div>
      </div>
      <ul className="min-w-44 max-w-xs flex-1 space-y-1 text-sm">
        {segments.map((s) => (
          <li
            key={s.key}
            onMouseEnter={() => setActiveKey(s.value > 0 ? s.key : null)}
            onMouseLeave={() => setActiveKey(null)}
            className={`flex items-center gap-2 rounded-md px-2 py-1 ${activeKey === s.key ? "bg-slate-100" : ""}`}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="text-slate-600">{s.label}</span>
            <span className="ml-auto pl-2 text-right font-semibold tabular-nums text-slate-900">{formatValue(s.value)}</span>
            <span className="w-12 text-right text-xs tabular-nums text-slate-500">{share(s.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
