import type { MetricSeries } from "../types";

export interface IotMiniSparklineProps {
  series: MetricSeries;
  targetValue?: number | null;
  strokeColor?: string;
}

export function IotMiniSparkline({
  series,
  targetValue = null,
  strokeColor = "#8B261D",
}: IotMiniSparklineProps) {
  const pts = series.points;
  const width = 220;
  const height = 52;
  const padX = 4;
  const padY = 6;

  if (pts.length === 0) {
    return (
      <div className="rounded-lg border border-stone-200/80 bg-cream/60 p-2.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-stone-800">{series.label}</span>
          <span className="text-stone-600">Chưa có điểm đo</span>
        </div>
      </div>
    );
  }

  const values = pts.map((p) => p.value);
  const allVals = targetValue !== null ? [...values, targetValue] : values;
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);
  const span = maxVal - minVal || 1;

  const toX = (idx: number) =>
    pts.length === 1
      ? width / 2
      : padX + (idx / (pts.length - 1)) * (width - padX * 2);
  const toY = (val: number) => height - padY - ((val - minVal) / span) * (height - padY * 2);

  const polyline = pts.map((p, i) => `${toX(i).toFixed(1)},${toY(p.value).toFixed(1)}`).join(" ");
  const area = `${toX(0).toFixed(1)},${(height - padY).toFixed(1)} ${polyline} ${toX(pts.length - 1).toFixed(1)},${(height - padY).toFixed(1)}`;
  const targetY = targetValue !== null ? toY(targetValue) : null;

  return (
    <div className="space-y-1.5 rounded-lg border border-stone-200/80 bg-white p-2.5">
      <div className="flex items-baseline justify-between gap-2 text-[11px]">
        <span className="font-semibold text-stone-900">{series.label}</span>
        <span className="font-bold tabular-nums text-mushroom">
          TB {series.avg ?? "—"} {series.unit}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-12 w-full overflow-visible"
        role="img"
        aria-label={`Biểu đồ ${series.label}`}
      >
        {targetY !== null && (
          <line
            x1={padX}
            y1={targetY}
            x2={width - padX}
            y2={targetY}
            stroke="#D97706"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        )}
        <polygon points={area} fill={strokeColor} fillOpacity="0.12" />
        <polyline
          fill="none"
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
      </svg>

      <div className="flex items-center justify-between text-[10px] tabular-nums text-stone-600">
        <span>
          Min: {series.min ?? "—"} {series.unit}
        </span>
        {targetValue !== null && (
          <span className="font-semibold text-amber-800">
            Chuẩn: {targetValue} {series.unit}
          </span>
        )}
        <span>
          Max: {series.max ?? "—"} {series.unit}
        </span>
      </div>
    </div>
  );
}
