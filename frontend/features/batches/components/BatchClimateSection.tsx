"use client";

import { Send, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { describeClimate } from "../climateFormat";
import type { ClimateSyncStatus } from "../climateTypes";
import { useBatchClimate } from "../hooks/useBatchClimate";
import { ClimateTargetsModal } from "./ClimateTargetsModal";

const STATUS: Record<ClimateSyncStatus, { label: string; className: string }> = {
  simulated: { label: "Giả lập", className: "border-amber-300 bg-amber-50 text-amber-800" },
  sent: { label: "Đã gửi", className: "border-emerald-300 bg-emerald-50 text-emerald-800" },
  failed: { label: "Lỗi", className: "border-red-300 bg-red-50 text-red-700" },
};

export function BatchClimateSection({ batchId, stage, canUpdate }: { batchId: number; stage: string; canUpdate: boolean }) {
  const { climate, error, sending, resend, reload } = useBatchClimate(batchId, stage);
  const [editing, setEditing] = useState(false);

  return (
    <section className="space-y-2.5 rounded-lg border border-slate-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-800">Ngưỡng môi trường gửi ThingsBoard</h3>
        {canUpdate && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="neutral" onClick={() => setEditing(true)}>
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Chỉnh ngưỡng
            </Button>
            {climate?.target && (
              <Button size="sm" variant="tonal" disabled={sending} onClick={() => void resend()}>
                <Send className="h-3.5 w-3.5" />
                {sending ? "Đang gửi..." : "Gửi lại"}
              </Button>
            )}
          </div>
        )}
      </div>

      {editing && (
        <ClimateTargetsModal
          canUpdate={canUpdate}
          onClose={() => {
            setEditing(false);
            reload();
          }}
        />
      )}

      {error && <Alert message={error} />}
      {!climate && !error && <p className="text-sm text-slate-500">Đang tải...</p>}
      {climate && (
        <>
          {climate.target ? (
            <dl className="flex flex-wrap gap-x-6 gap-y-1.5">
              {describeClimate(climate.target).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="text-sm font-medium tabular-nums text-slate-900">{value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-slate-500">Chặng {climate.stageLabel} không gửi ngưỡng mới.</p>
          )}
          {!climate.live && (
            <p className="text-xs text-slate-500">Đang giả lập: chưa khai báo thiết bị ThingsBoard nên chưa gửi đi đâu.</p>
          )}
          {climate.syncs.length > 0 && (
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {climate.syncs.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-2 py-1.5 text-xs">
                  <span className={`rounded-full border px-2 py-0.5 font-medium ${STATUS[s.status].className}`}>
                    {STATUS[s.status].label}
                  </span>
                  <span className="font-medium text-slate-800">{s.stageLabel}</span>
                  <span className="text-slate-500">
                    {new Date(s.createdAt).toLocaleString("vi-VN")}, {s.createdByName}
                  </span>
                  {s.error && <span className="basis-full text-red-700">{s.error}</span>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
