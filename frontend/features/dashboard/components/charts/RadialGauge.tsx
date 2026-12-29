"use client";

import { useMemo } from "react";
import { PolarAngleAxis, RadialBar, RadialBarChart, ResponsiveContainer } from "recharts";
import { formatPercent } from "../../format";
import { ANIMATION_MS, CHART_COLORS } from "./theme";

/** Đồng hồ phần trăm 0–100. `warning` đổi sang màu cảnh báo, chữ dưới số nói rõ lý do. */
export function RadialGauge({ percent, caption, warning }: { percent: number; caption: string; warning: boolean }) {
  const data = useMemo(() => [{ percent }], [percent]);
  return (
    <div className="relative h-40 w-44 shrink-0" role="img" aria-label={`${caption}: ${formatPercent(percent)}`}>
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart data={data} innerRadius="76%" outerRadius="100%" startAngle={220} endAngle={-40}>
          <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
          <RadialBar
            dataKey="percent"
            fill={warning ? CHART_COLORS.nearExpiry : CHART_COLORS.ok}
            background={{ fill: "#f1f5f9" }}
            cornerRadius={12}
            animationDuration={ANIMATION_MS}
          />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold tabular-nums text-slate-900">{formatPercent(percent)}</span>
        <span className="text-xs text-slate-500">
          {warning ? "⚠ " : ""}
          {caption}
        </span>
      </div>
    </div>
  );
}
