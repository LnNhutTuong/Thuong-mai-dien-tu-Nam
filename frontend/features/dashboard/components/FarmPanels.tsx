"use client";

import Link from "next/link";
import { useMemo } from "react";
import { formatCompact, formatKg, formatNumber, formatPercent, periodLabel, periodTitle } from "../format";
import type { CleanRate, Granularity, Harvest } from "../types";
import { RadialGauge } from "./charts/RadialGauge";
import { SeriesChart } from "./charts/SeriesChart";
import { CHART_COLORS } from "./charts/theme";
import { Panel } from "./Panel";

const SERIES = [
  { key: "fresh", label: "Tươi", color: CHART_COLORS.fresh },
  { key: "dry", label: "Khô", color: CHART_COLORS.dry },
];

function CleanSummary({ cleanRate }: { cleanRate: CleanRate }) {
  const overWarning =
    cleanRate.cleanPercent !== null && 100 - cleanRate.cleanPercent > cleanRate.lossWarningPercent;
  return (
    <div className="flex flex-col items-center gap-2 text-xs text-slate-600">
      {cleanRate.cleanPercent !== null && (
        <RadialGauge percent={cleanRate.cleanPercent} caption="bịch sạch mốc" warning={overWarning} />
      )}
      {cleanRate.warningCount > 0 && (
        <p className="font-medium text-amber-800">
          ⚠ {formatNumber(cleanRate.warningCount)} lô hao hụt trên {cleanRate.lossWarningPercent}%
        </p>
      )}
      {cleanRate.contaminants.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-2">
          {cleanRate.contaminants.map((c) => (
            <li key={c.code} className="rounded-full bg-slate-100 px-2.5 py-1">
              {c.label}: <b className="tabular-nums">{formatNumber(c.quantity)}</b> bịch
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CleanTable({ cleanRate }: { cleanRate: CleanRate }) {
  return (
    <div className="overflow-x-auto">
      <table className="admin-list w-full text-left text-sm">
        <thead className="border-b border-slate-200 text-xs text-slate-500">
          <tr>
            <th className="py-2 pr-3 font-medium">Lô</th>
            <th className="py-2 pr-3 font-medium">Chặng</th>
            <th className="py-2 pr-3 text-right font-medium">Bịch loại</th>
            <th className="py-2 text-right font-medium">Sạch</th>
          </tr>
        </thead>
        <tbody>
          {cleanRate.batches.map((b) => (
            <tr key={b.batchId} className="border-b border-slate-100 last:border-0">
              <td data-label="Lô" className="py-2 pr-3">
                <Link href="/admin/batches" className="font-medium text-slate-900 hover:underline">
                  {b.batchCode}
                </Link>
              </td>
              <td data-label="Chặng" className="py-2 pr-3 text-slate-600">{b.statusLabel}</td>
              <td data-label="Bịch loại" className="py-2 pr-3 text-right tabular-nums text-slate-600">
                {formatNumber(b.rejectedBagCount)} / {formatNumber(b.bagCount)}
              </td>
              <td data-label="Sạch" className="py-2 text-right tabular-nums">
                {b.lossWarning ? (
                  <span
                    className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-800 ring-1 ring-amber-200"
                    title={`Hao hụt trên ${cleanRate.lossWarningPercent}%`}
                  >
                    ⚠ {formatPercent(b.cleanPercent)}
                  </span>
                ) : (
                  formatPercent(b.cleanPercent)
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FarmPanels({ harvest, cleanRate, granularity }: {
  harvest: Harvest;
  cleanRate: CleanRate;
  granularity: Granularity;
}) {
  const points = useMemo(
    () =>
      harvest.series.map((p) => ({
        id: p.periodStart,
        label: periodLabel(p.periodStart, granularity),
        title: periodTitle(p.periodStart, granularity),
        values: { fresh: p.freshKg, dry: p.dryKg },
      })),
    [harvest.series, granularity],
  );

  return (
    <div className="space-y-4">
      <Panel title="Sản lượng thu hoạch" note="kg">
        <SeriesChart
          kind="group"
          series={SERIES}
          points={points}
          height={280}
          emptyText="Chưa ghi đợt hái hay mẻ sấy nào trong khoảng này."
          formatValue={formatKg}
          formatAxis={formatCompact}
        />
      </Panel>
      <Panel title="Sạch mốc theo lô" note={`${formatNumber(cleanRate.batchCount)} lô trong kỳ`}>
        {cleanRate.batches.length === 0 ? (
          <p className="text-sm text-slate-500">Không có lô nào đang nuôi trong khoảng này.</p>
        ) : (
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[18rem_minmax(0,1fr)]">
            <CleanSummary cleanRate={cleanRate} />
            <CleanTable cleanRate={cleanRate} />
          </div>
        )}
        {cleanRate.batchCount > cleanRate.batches.length && (
          <p className="mt-2 text-xs text-slate-500">
            {cleanRate.batches.length} lô tỷ lệ sạch thấp nhất / {cleanRate.batchCount} lô
          </p>
        )}
      </Panel>
    </div>
  );
}
