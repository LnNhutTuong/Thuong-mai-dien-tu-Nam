"use client";

import { useMemo, useState } from "react";
import { formatCompact, formatMoney, formatNumber, periodLabel, periodTitle } from "../format";
import type { Granularity, Revenue } from "../types";
import { DonutChart } from "./charts/DonutChart";
import { type ChartPoint, SeriesChart } from "./charts/SeriesChart";
import { CHART_COLORS } from "./charts/theme";
import { Panel } from "./Panel";

const SERIES = [
  { key: "b2c", label: "B2C (lẻ)", color: CHART_COLORS.b2c },
  { key: "b2b", label: "B2B (sỉ)", color: CHART_COLORS.b2b },
];

const VIEWS = [
  { key: "period", label: "Theo kỳ" },
  { key: "total", label: "Cộng dồn" },
] as const;

type View = (typeof VIEWS)[number]["key"];

export function RevenuePanels({ revenue, granularity }: { revenue: Revenue; granularity: Granularity }) {
  const [view, setView] = useState<View>("period");
  const points = useMemo<ChartPoint[]>(() => {
    let b2c = 0;
    let b2b = 0;
    return revenue.series.map((p) => {
      b2c += p.b2c;
      b2b += p.b2b;
      return {
        id: p.periodStart,
        label: periodLabel(p.periodStart, granularity),
        title: periodTitle(p.periodStart, granularity),
        values: view === "total" ? { b2c, b2b } : { b2c: p.b2c, b2b: p.b2b },
      };
    });
  }, [revenue.series, granularity, view]);
  const channels = useMemo(
    () => [
      { key: "b2c", label: "B2C (lẻ)", value: revenue.b2c, color: CHART_COLORS.b2c },
      { key: "b2b", label: "B2B (sỉ)", value: revenue.b2b, color: CHART_COLORS.b2b },
    ],
    [revenue.b2c, revenue.b2b],
  );
  const best = revenue.topProducts[0]?.amount ?? 0;

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <Panel
        title="Doanh thu"
        className="flex flex-col xl:col-span-2"
        note={
          <div role="group" aria-label="Cách xem doanh thu" className="flex rounded-lg bg-slate-100 p-0.5">
            {VIEWS.map((v) => (
              <button
                key={v.key}
                type="button"
                aria-pressed={view === v.key}
                onClick={() => setView(v.key)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${
                  view === v.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        }
      >
        <SeriesChart
          kind={view === "total" ? "area" : "stack"}
          series={SERIES}
          points={points}
          height={340}
          stretch
          totalLabel="Tổng"
          emptyText="Chưa có đơn nào xuất kho trong khoảng này."
          formatValue={formatMoney}
          formatAxis={formatCompact}
        />
      </Panel>
      <div className="min-w-0 space-y-4">
        <Panel title="Kênh bán">
          <DonutChart
            segments={channels}
            totalLabel="Tổng"
            formatValue={formatMoney}
            formatCenter={formatCompact}
            emptyText="Chưa có doanh thu trong khoảng này."
          />
        </Panel>
        <Panel title="Bán chạy" note="theo tiền hàng">
          {revenue.topProducts.length === 0 ? (
            <p className="text-sm text-slate-500">Chưa có hàng bán ra trong khoảng này.</p>
          ) : (
            <ol className="space-y-3">
              {revenue.topProducts.map((p, index) => (
                <li key={p.productId} className="flex gap-3 text-sm">
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      index === 0 ? "bg-brand text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-slate-900" title={p.sku}>
                      {p.productName}
                    </div>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs tabular-nums text-slate-500">
                      <span>
                        {formatNumber(p.quantity)} {p.unit}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">{formatMoney(p.amount)}</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-brand to-emerald-400 transition-[width] duration-700 motion-reduce:transition-none"
                        style={{ width: `${best > 0 ? (p.amount / best) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </div>
  );
}
