"use client";

import { Copy } from "lucide-react";
import type { ReactNode } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { formatDate, formatNumber } from "../format";
import { useTraceProfile } from "../hooks/useTraceProfile";
import type { BatchProfile } from "../types";

function Section({ title, empty, children }: { title: string; empty: boolean; children: ReactNode }) {
  return (
    <section className="border-t border-slate-100 pt-3">
      <h3 className="mb-1.5 text-sm font-semibold text-slate-900">{title}</h3>
      {empty ? <p className="text-sm text-slate-400">Chưa có</p> : <ul className="space-y-1.5 text-sm text-slate-700">{children}</ul>}
    </section>
  );
}

function Summary({ data }: { data: BatchProfile }) {
  const facts: [string, string][] = [
    ["Công thức", data.formula_name],
    ["Nguồn giống gốc", data.strain_source ?? "—"],
    ["Phụ trách", data.assignee_name ?? "—"],
    ["Bắt đầu", formatDate(data.start_date)],
    ["Kết thúc", formatDate(data.actual_end_date)],
    ["Số bịch", `${formatNumber(data.bag_count)} (hủy ${formatNumber(data.rejected_bag_count)}, ${formatNumber(data.loss_percent)}%)`],
    ["Nấm khô / tươi", `${formatNumber(data.dry_yield_kg ?? 0)} / ${formatNumber(data.fresh_yield_kg ?? 0)} kg`],
  ];
  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-sm">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-slate-500">{label}</dt>
          <dd className="text-slate-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ProfileModal({ batchId, batchCode, onClose }: { batchId: number; batchCode: string; onClose: () => void }) {
  const { profile, error, copyJson } = useTraceProfile(batchId);
  const data = profile?.data;

  return (
    <Modal title={`Hồ sơ lô ${batchCode}`} description="Nội dung gửi sang Dự án 3, không kèm giá" className="max-w-2xl" onClose={onClose}>
      {error && <Alert message={error} />}
      {!profile && !error && <p className="text-sm text-slate-500">Đang tải...</p>}
      {profile && data && (
        <div className="space-y-3">
          {profile.blocker && <Alert kind="info" message={`Chưa gửi được: ${profile.blocker}`} />}
          <Summary data={data} />

          <Section title="Nguyên liệu và lô nguồn" empty={data.materials.length === 0}>
            {data.materials.map((m) => (
              <li key={m.sku}>
                {m.name}: {formatNumber(m.required_quantity)} {m.unit}
                <p className="text-xs text-slate-500">
                  {m.source_lots.length === 0
                    ? "Chưa xuất kho cho lô này"
                    : m.source_lots
                        .map((s) => `${s.lot_code}${s.supplier_name ? ` (${s.supplier_name})` : ""}: ${formatNumber(s.quantity)}`)
                        .join(", ")}
                </p>
              </li>
            ))}
          </Section>

          <Section title="Các chặng đã qua" empty={data.stages.length === 0}>
            {data.stages.map((s) => (
              <li key={`${s.stage}-${s.at}`} className="flex justify-between gap-3">
                <span>{s.name}</span>
                <span className="tabular-nums text-slate-500">{formatDate(s.at)}</span>
              </li>
            ))}
          </Section>

          <Section title="Thu hoạch và sấy" empty={data.harvests.length === 0}>
            {data.harvests.map((h, i) => (
              <li key={`h-${i}`}>Hái ngày {formatDate(h.date)}: {formatNumber(h.fresh_kg)} kg tươi</li>
            ))}
            {data.drying_runs.map((r, i) => (
              <li key={`r-${i}`}>
                Sấy ngày {formatDate(r.date)}: {formatNumber(r.temperature_c)}°C, {formatNumber(r.duration_hours)} giờ, độ ẩm cuối{" "}
                {formatNumber(r.final_moisture_percent)}%, ra {formatNumber(r.dry_kg)} kg
              </li>
            ))}
          </Section>

          <Section title="Lô thành phẩm" empty={data.finished_lots.length === 0}>
            {data.finished_lots.map((lot) => (
              <li key={lot.lot_code}>
                {lot.product_name}: {formatNumber(lot.quantity)} {lot.unit}
                <p className="text-xs text-slate-500">
                  {lot.lot_code}, hạn dùng {formatDate(lot.expiry_date)}, {lot.cartons.length} thùng
                  {lot.test_codes && " (mã thùng thử nghiệm)"}
                </p>
              </li>
            ))}
          </Section>

          <details className="border-t border-slate-100 pt-3">
            <summary className="cursor-pointer text-sm font-semibold text-slate-900">Dữ liệu gửi đi (JSON)</summary>
            <Button size="sm" variant="neutral" className="mt-2" onClick={copyJson}>
              <Copy className="h-3.5 w-3.5" />
              Sao chép
            </Button>
            <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
              {JSON.stringify(data, null, 2)}
            </pre>
          </details>
        </div>
      )}
    </Modal>
  );
}
