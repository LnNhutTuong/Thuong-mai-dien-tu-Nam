"use client";

import { useId, useMemo } from "react";
import { Area, AreaChart, Bar, BarChart, BarStack, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ANIMATION_MS, AXIS_TICK, CHART_COLORS } from "./theme";
import { TooltipCard } from "./TooltipCard";

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
}

export interface ChartPoint {
  id: string;
  label: string;
  title: string;
  values: Record<string, number>;
}

interface SeriesChartProps {
  /** stack: cột chồng; group: cột cạnh nhau; area: vùng chồng (dùng cho số cộng dồn). */
  kind: "stack" | "group" | "area";
  series: readonly ChartSeries[];
  points: readonly ChartPoint[];
  emptyText: string;
  formatValue: (value: number) => string;
  formatAxis: (value: number) => string;
  totalLabel?: string;
  /** Chiều cao phần vẽ; khi `stretch` thì là mức tối thiểu. */
  height?: number;
  /** Giãn cho kín khung cha (khung cha phải là flex cột). */
  stretch?: boolean;
}

type Row = Record<string, string | number>;

export function SeriesChart(props: SeriesChartProps) {
  const { kind, series, points, emptyText, formatValue, formatAxis, totalLabel, height = 260, stretch } = props;
  const gradient = `g${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const rows = useMemo<Row[]>(
    () => points.map((p) => ({ ...p.values, periodLabel: p.label, periodTitle: p.title })),
    [points],
  );

  if (!points.some((p) => series.some((s) => p.values[s.key] > 0))) {
    return <p className="py-16 text-center text-sm text-slate-500">{emptyText}</p>;
  }

  const fill = (key: string) => `url(#${gradient}-${key})`;
  const defs = (
    <defs>
      {series.map((s) => (
        <linearGradient key={s.key} id={`${gradient}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={s.color} stopOpacity={kind === "area" ? 0.4 : 1} />
          <stop offset="100%" stopColor={s.color} stopOpacity={kind === "area" ? 0.04 : 0.6} />
        </linearGradient>
      ))}
    </defs>
  );
  const axes = (
    <>
      <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
      <XAxis dataKey="periodLabel" tickLine={false} axisLine={false} tick={AXIS_TICK} minTickGap={16} />
      <YAxis tickLine={false} axisLine={false} tick={AXIS_TICK} tickFormatter={formatAxis} width={48} />
      <Tooltip
        cursor={kind === "area" ? { stroke: "#94a3b8", strokeWidth: 1 } : { fill: CHART_COLORS.cursor }}
        content={({ active, payload }) => {
          const row = payload?.[0]?.payload as Row | undefined;
          if (!active || !row) return null;
          const total = series.reduce((sum, s) => sum + Number(row[s.key]), 0);
          return (
            <TooltipCard
              title={String(row.periodTitle)}
              rows={series.map((s) => ({ ...s, value: formatValue(Number(row[s.key])) }))}
              footer={totalLabel ? `${totalLabel}: ${formatValue(total)}` : undefined}
            />
          );
        }}
      />
    </>
  );
  const margin = { top: 8, right: 4, bottom: 0, left: 0 };

  return (
    <div className={stretch ? "flex flex-1 flex-col" : undefined}>
      <ul className="mb-2 flex gap-4 text-xs text-slate-600">
        {series.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
            {s.label}
          </li>
        ))}
      </ul>
      <div className={stretch ? "relative flex-1" : "relative"} style={stretch ? { minHeight: height } : { height }}>
        <div className="absolute inset-0">
          <ResponsiveContainer width="100%" height="100%">
            {kind === "area" ? (
              <AreaChart data={rows} margin={margin}>
                {defs}
                {axes}
                {series.map((s) => (
                  <Area
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label}
                    stackId="total"
                    stroke={s.color}
                    strokeWidth={2}
                    fill={fill(s.key)}
                    activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2 }}
                    animationDuration={ANIMATION_MS}
                  />
                ))}
              </AreaChart>
            ) : (
              <BarChart data={rows} margin={margin} barGap={2}>
                {defs}
                {axes}
                {kind === "stack" ? (
                  <BarStack radius={[6, 6, 0, 0]}>
                    {series.map((s) => (
                      <Bar
                        key={s.key}
                        dataKey={s.key}
                        name={s.label}
                        fill={fill(s.key)}
                        stroke="#fff"
                        strokeWidth={1}
                        maxBarSize={26}
                        animationDuration={ANIMATION_MS}
                      />
                    ))}
                  </BarStack>
                ) : (
                  series.map((s) => (
                    <Bar
                      key={s.key}
                      dataKey={s.key}
                      name={s.label}
                      fill={fill(s.key)}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={18}
                      animationDuration={ANIMATION_MS}
                    />
                  ))
                )}
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>
      <details className="mt-2 text-xs text-slate-600">
        <summary className="cursor-pointer select-none hover:text-slate-900">Xem bảng số</summary>
        <div className="mt-2 max-h-48 overflow-auto">
          <table className="w-full text-left tabular-nums">
            <thead className="text-slate-500">
              <tr>
                <th className="py-1 font-medium">Thời gian</th>
                {series.map((s) => (
                  <th key={s.key} className="py-1 text-right font-medium">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.id} className="border-t border-slate-100">
                  <td className="py-1">{p.title}</td>
                  {series.map((s) => (
                    <td key={s.key} className="py-1 text-right">
                      {formatValue(p.values[s.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
