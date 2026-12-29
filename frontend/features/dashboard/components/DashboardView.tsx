"use client";

import { Download, Printer } from "lucide-react";
import { useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Skeleton } from "@/shared/ui/Skeleton";
import { useDashboard } from "../hooks/useDashboard";
import { useToday } from "../hooks/useToday";
import { type PresetKey, PRESETS, presetRange } from "../range";
import { downloadDashboardExcel } from "../service";
import type { DateRange } from "../types";
import { FarmPanels } from "./FarmPanels";
import { KpiStrip } from "./KpiStrip";
import { ReportModal } from "./ReportModal";
import { RevenuePanels } from "./RevenuePanels";
import { StockPanel } from "./StockPanel";

const dateInput =
  "h-8 min-w-0 rounded-lg border border-slate-200 bg-white px-1 text-xs text-slate-800 sm:px-2 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15";

export function DashboardView() {
  const today = useToday();
  const [preset, setPreset] = useState<PresetKey | null>("30d");
  const [custom, setCustom] = useState<DateRange>(() => presetRange("30d"));
  const [draft, setDraft] = useState<DateRange | null>(null);
  const [exporting, setExporting] = useState(false);
  const [printing, setPrinting] = useState(false);
  // Khoảng chọn nhanh tính lại theo ngày hôm nay, không đóng băng lúc mở trang
  const range = preset ? presetRange(preset, today) : custom;
  const shownRange = draft ?? range;
  const { data, loading, error } = useDashboard(range);

  const draftInvalid = shownRange.from !== "" && shownRange.to !== "" && shownRange.from > shownRange.to;

  function choosePreset(key: PresetKey) {
    setPreset(key);
    setDraft(null);
  }

  function editDraft(next: DateRange) {
    if (next.from && next.to && next.from <= next.to) {
      setPreset(null);
      setCustom(next);
      setDraft(null);
    } else {
      setDraft(next);
    }
  }

  async function exportExcel() {
    setExporting(true);
    try {
      const url = URL.createObjectURL(await downloadDashboardExcel(range));
      const link = document.createElement("a");
      link.href = url;
      link.download = `bao-cao-${range.from}-${range.to}.xlsx`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify.success("Đã xuất file Excel");
    } catch (e) {
      notify.error("Không xuất được Excel", errorMessage(e));
    } finally {
      setExporting(false);
    }
  }

  const canExport = (data?.exportSections.length ?? 0) > 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="Khoảng thời gian" className="grid w-full grid-cols-5 rounded-lg border sm:flex sm:w-auto border-slate-200 bg-white p-0.5">
          {PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={preset === p.key}
              onClick={() => choosePreset(p.key)}
              className={`rounded-md px-1 py-1 sm:h-7 sm:px-2.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${
                preset === p.key ? "bg-brand/10 text-brand-dark" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-1.5 text-xs text-slate-500 sm:flex sm:w-auto">
          <input
            type="date"
            aria-label="Từ ngày"
            className={dateInput}
            value={shownRange.from}
            max={today}
            onChange={(e) => editDraft({ ...shownRange, from: e.target.value })}
          />
          đến
          <input
            type="date"
            aria-label="Đến ngày"
            className={dateInput}
            value={shownRange.to}
            max={today}
            onChange={(e) => editDraft({ ...shownRange, to: e.target.value })}
          />
        </div>
        {draftInvalid && <span className="text-xs text-red-600">Ngày bắt đầu phải trước ngày kết thúc</span>}
        {canExport && (
          <div className="ml-auto grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
            <Button variant="neutral" size="sm" disabled={exporting || loading} onClick={() => void exportExcel()}>
              <Download className="h-3.5 w-3.5" />
              {exporting ? "Đang xuất..." : "Xuất Excel"}
            </Button>
            <Button variant="neutral" size="sm" disabled={loading} onClick={() => setPrinting(true)}>
              <Printer className="h-3.5 w-3.5" />
              In / PDF
            </Button>
          </div>
        )}
      </div>

      {error && <Alert message={data ? `Không tải được số mới: ${error}. Đang hiện số lần trước.` : error} />}

      {!data ? (
        loading && (
          <>
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-96 w-full" />
          </>
        )
      ) : (
        <div className={`space-y-4 transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
          <KpiStrip data={data} />
          {data.revenue && <RevenuePanels revenue={data.revenue} granularity={data.granularity} />}
          {data.harvest && data.cleanRate && (
            <FarmPanels harvest={data.harvest} cleanRate={data.cleanRate} granularity={data.granularity} />
          )}
          {data.stock && <StockPanel stock={data.stock} />}
        </div>
      )}

      {printing && data && <ReportModal data={data} onClose={() => setPrinting(false)} />}
    </div>
  );
}
