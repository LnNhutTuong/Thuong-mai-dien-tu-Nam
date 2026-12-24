"use client";

import {
  CheckCircle2,
  Cpu,
  ExternalLink,
  FileText,
  Fingerprint,
  PackageCheck,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useBatchIotSummary } from "../hooks/useBatchIotSummary";
import type { StageSummary, StoreProduct } from "../types";
import { IotMiniSparkline } from "./IotMiniSparkline";

export interface BatchIotCertificateCardProps {
  product: StoreProduct;
}

const STAGE_STATUS_LABEL: Record<StageSummary["status"], { text: string; cls: string }> = {
  completed: { text: "Đã chốt", cls: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  in_progress: { text: "Đang chạy", cls: "bg-amber-50 text-amber-900 border-amber-200" },
  not_started: { text: "Chưa tới chặng", cls: "bg-stone-100 text-stone-700 border-stone-200" },
  unavailable: { text: "Chưa có cảm biến", cls: "bg-stone-100 text-stone-700 border-stone-200" },
};

function formatDateVi(iso: string | null): string {
  if (!iso) return "—";
  const parts = iso.slice(0, 10).split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
}

export function BatchIotCertificateCard({ product }: BatchIotCertificateCardProps) {
  const trace = product.traceability;
  const batchCode = trace?.batchCode || product.defaultBatchCode || "";
  const traceUrl = trace?.traceUrl || (batchCode ? `https://trace.mekonggreenai.vn/${encodeURIComponent(batchCode)}` : "");

  const { summary, loading } = useBatchIotSummary(batchCode);

  const stagesWithSeries = (summary?.stages ?? []).filter((s) => s.series.some((m) => m.points.length > 0));
  const anyTampered = (summary?.stages ?? []).some((s) => s.verified === false);

  return (
    <section
      aria-label="Hồ sơ Lô sản xuất IoT"
      className="space-y-4 rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs"
    >
      {/* Header + batch_code FEFO */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-mushroom-soft text-mushroom">
            <Cpu className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold uppercase text-stone-900">Hồ sơ Lô IoT đang bán</h2>
            <p className="text-[11px] text-stone-600">
              {trace?.source === "fefo"
                ? "Tự động gắn lô còn tồn HSD gần nhất (FEFO)"
                : "Lô tham chiếu của sản phẩm"}
            </p>
          </div>
        </div>

        {batchCode && (
          <span className="rounded-full border border-mushroom/30 bg-mushroom-soft px-3 py-1 font-mono text-xs font-bold text-mushroom-dark">
            {batchCode}
          </span>
        )}
      </div>

      {/* Tồn kho thực tế FEFO & Hạn sử dụng */}
      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-xl border border-stone-200/80 bg-cream/70 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-600">
            <PackageCheck className="h-3.5 w-3.5 text-mushroom" />
            Tồn kho khả dụng (FEFO)
          </div>
          <div className="mt-1 text-sm font-bold tabular-nums text-stone-900">
            {trace?.availableQuantity !== null && trace?.availableQuantity !== undefined
              ? `${trace.availableQuantity.toLocaleString("vi-VN")} đơn vị`
              : "Đang cập nhật kho"}
          </div>
          {trace?.lotCode && (
            <div className="mt-0.5 text-[11px] text-stone-600">Mã lô kho: {trace.lotCode}</div>
          )}
        </div>

        <div className="rounded-xl border border-stone-200/80 bg-cream/70 p-3">
          <div className="text-[11px] font-semibold text-stone-600">Hạn sử dụng lô xuất</div>
          <div className="mt-1 text-sm font-bold tabular-nums text-stone-900">
            {formatDateVi(trace?.expiryDate ?? null)}
          </div>
          <div className="mt-0.5 text-[11px] text-stone-600">Sấy lạnh 25°C · GACP-WHO</div>
        </div>
      </div>

      {/* Biểu đồ mini đường cong nhiệt / ẩm / hấp PT100 / sấy lạnh */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold uppercase text-stone-800">
            Biểu đồ vi khí hậu &amp; sấy lạnh 25°C
          </span>
          {summary && (
            <span className="text-[11px] text-stone-600">
              {summary.complete ? "Đủ 4/4 chặng" : "Đang cập nhật chặng"}
            </span>
          )}
        </div>

        {loading ? (
          <div className="h-24 animate-pulse rounded-xl bg-stone-100" />
        ) : stagesWithSeries.length > 0 ? (
          <div className="space-y-3">
            {stagesWithSeries.map((stage) => {
              const badge = STAGE_STATUS_LABEL[stage.status];
              return (
                <div
                  key={stage.stage}
                  className="space-y-2 rounded-xl border border-stone-200/80 bg-cream/50 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-stone-900">{stage.label}</span>
                    <div className="flex items-center gap-2">
                      {stage.minutesAtTarget !== null && stage.targetCelsius !== null && (
                        <span className="text-[11px] font-semibold text-mushroom">
                          Đạt {stage.targetCelsius}°C: {stage.minutesAtTarget} phút
                        </span>
                      )}
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                        {badge.text}
                      </span>
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {stage.series.slice(0, 2).map((s) => (
                      <IotMiniSparkline
                        key={s.key}
                        series={s}
                        targetValue={stage.targetCelsius}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-stone-200/80 bg-cream/60 px-3 py-2.5 text-xs text-stone-700">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-mushroom" />
            <span>
              Chờ đồng bộ biểu đồ PT100 121°C &amp; Sấy lạnh 25°C của lô {batchCode || "đang xuất"} từ ThingsBoard.
            </span>
          </div>
        )}
      </div>

      {/* Ảnh thực địa & Phiếu kiểm nghiệm PDF — thu gọn thành 2 thẻ ngang tinh tế */}
      <div className="grid grid-cols-2 gap-2.5">
        <a
          href={traceUrl ? `${traceUrl}#photos` : "#"}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2.5 rounded-xl border border-stone-200/80 bg-cream/60 p-2.5 transition-colors hover:border-mushroom hover:bg-mushroom-soft/40"
        >
          <img
            src="/images/hero-farm-harvest.jpg"
            alt={`Ảnh thực địa nhà nấm lô ${batchCode}`}
            className="h-10 w-10 shrink-0 rounded-lg object-cover"
          />
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-stone-900">Ảnh thực địa lô</div>
            <div className="truncate text-[11px] text-stone-600">Nhà nấm IoT</div>
          </div>
        </a>

        <a
          href={traceUrl ? `${traceUrl}#certificates` : "#"}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2.5 rounded-xl border border-stone-200/80 bg-cream/60 p-2.5 transition-colors hover:border-mushroom hover:bg-mushroom-soft/40"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-mushroom-soft text-mushroom">
            <FileText className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-stone-900">Kiểm nghiệm PDF</div>
            <div className="truncate text-[11px] text-stone-600">Pasteur · GACP</div>
          </div>
        </a>
      </div>

      {/* Dấu vân tay SHA-256 */}
      <div className="rounded-xl border border-stone-200/80 bg-stone-50 p-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-stone-800">
            <Fingerprint className="h-3.5 w-3.5 text-mushroom" /> Chữ ký toàn vẹn SHA-256
          </span>
          {anyTampered ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700">
              <ShieldAlert className="h-3.5 w-3.5" /> Sai lệch dữ liệu
            </span>
          ) : summary?.sha256 ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" /> Đã xác thực
            </span>
          ) : (
            <span className="text-[11px] text-stone-600">Chờ chốt chặng SCADA</span>
          )}
        </div>
        {summary?.sha256 && (
          <div className="mt-1.5 break-all rounded-md bg-white px-2.5 py-1.5 font-mono text-[10px] text-stone-700">
            {summary.sha256}
          </div>
        )}
      </div>

      {/* Nút Xem đầy đủ TXNG -> */}
      {traceUrl && (
        <a
          href={traceUrl}
          target="_blank"
          rel="noreferrer"
          className="flex w-full items-center justify-center gap-2 rounded-full bg-mushroom px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-amber-50 transition-colors hover:bg-mushroom-dark"
        >
          <span>Xem đầy đủ TXNG</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      )}
    </section>
  );
}
