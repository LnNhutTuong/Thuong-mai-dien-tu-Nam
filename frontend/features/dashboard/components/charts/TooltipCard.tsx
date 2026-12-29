export interface TooltipRow {
  key: string;
  label: string;
  color: string;
  value: string;
}

export function TooltipCard({ title, rows, footer }: { title: string; rows: TooltipRow[]; footer?: string }) {
  return (
    <div className="min-w-40 rounded-lg bg-slate-900/95 px-3 py-2 text-xs text-white shadow-xl">
      <div className="mb-1 text-slate-300">{title}</div>
      {rows.map((row) => (
        <div key={row.key} className="flex items-center gap-2 py-0.5 tabular-nums">
          <span className="h-2 w-2 rounded-full" style={{ background: row.color }} />
          <span className="text-slate-300">{row.label}</span>
          <span className="ml-auto pl-3 font-semibold">{row.value}</span>
        </div>
      ))}
      {footer && <div className="mt-1 border-t border-white/15 pt-1 text-right font-semibold tabular-nums">{footer}</div>}
    </div>
  );
}
