import type { ReactNode } from "react";

export function Panel({ title, note, children, className = "" }: {
  title: string;
  note?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {note && <div className="text-xs text-slate-500">{note}</div>}
      </div>
      {children}
    </section>
  );
}
