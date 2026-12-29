"use client";

import {
  Activity,
  ArrowRight,
  Box,
  Check,
  FlaskConical,
  Layers,
  MoreHorizontal,
  Plus,
  Search,
  Thermometer,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/DropdownMenu";
import { Skeleton } from "@/shared/ui/Skeleton";
import { useProductionBatches } from "../hooks/useProductionBatches";
import { BATCH_STAGES, type BatchStatus, type ProductionBatch } from "../types";
import { BatchCreateModal } from "./BatchCreateModal";
import { BatchDetailModal } from "./BatchDetailModal";
import { ClimateTargetsModal } from "./ClimateTargetsModal";
import { SubstrateFormulasView } from "./SubstrateFormulasView";

type Tab = "batches" | "formulas";

export interface BatchesWorkspaceViewProps {
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

function stageIndex(status: BatchStatus): number {
  const idx = BATCH_STAGES.findIndex((s) => s.code === status);
  return idx >= 0 ? idx : 0;
}

function stagePercent(status: BatchStatus): number {
  const idx = stageIndex(status);
  return Math.round(((idx + 1) / BATCH_STAGES.length) * 100);
}

function stageBadgeClass(status: BatchStatus): string {
  if (status === "say_lanh_dong_goi") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (status === "phoi_tron") {
    return "border-slate-200 bg-slate-100 text-slate-700";
  }
  return "border-sky-200 bg-sky-50 text-sky-700";
}

function formatViDate(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function BatchesWorkspaceView({ canCreate, canUpdate, canDelete }: BatchesWorkspaceViewProps) {
  const [tab, setTab] = useState<Tab>("batches");
  const { batches, formulas, options, loading, error, reload, create, update, advance, remove, issueMaterials, addDiscard, removeDiscard, loadDiscardPhoto, revertRejection, addHarvest, removeHarvest, addDryingRun, removeDryingRun } =
    useProductionBatches();

  const [statusFilter, setStatusFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [formulaCreateSignal, setFormulaCreateSignal] = useState(0);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<ProductionBatch | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const selectedBatch = useMemo(
    () => batches.find((b) => b.id === selectedId) ?? null,
    [batches, selectedId],
  );

  const stats = useMemo(() => {
    const completed = batches.filter((b) => b.status === "say_lanh_dong_goi").length;
    const running = batches.length - completed;
    const totalBags = batches.reduce((sum, b) => sum + b.bagCount, 0);
    return { total: batches.length, completed, running, totalBags };
  }, [batches]);

  const batchCountsByFormula = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const b of batches) {
      counts[b.formulaId] = (counts[b.formulaId] ?? 0) + 1;
    }
    return counts;
  }, [batches]);

  const filteredBatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return batches.filter((b) => {
      if (statusFilter && b.status !== statusFilter) return false;
      if (
        q &&
        !b.batchCode.toLowerCase().includes(q) &&
        !b.formulaName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [batches, statusFilter, search]);

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    const result = await remove(deleting.id);
    setDeleteLoading(false);
    setDeleting(null);
    setActionError(result.ok ? null : result.error);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Sản xuất lô &amp; Công thức phôi</h1>
        <p className="mt-1 text-sm text-slate-500">
          Quản lý lô VCD-YYYY-NNN theo 6 chặng và định lượng công thức phôi (BOM)
        </p>
      </div>

      <div className="admin-metrics grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-600">
            <span>Tổng lô sản xuất</span>
            <Layers className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 text-2xl font-bold tabular-nums text-slate-900">{stats.total}</div>
          <div className="mt-1 text-xs text-slate-500">{stats.completed} lô đã hoàn thành chặng 6</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-600">
            <span>Lô đang chạy</span>
            <Activity className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 text-2xl font-bold tabular-nums text-slate-900">{stats.running}</div>
          <div className="mt-1 text-xs text-slate-500">Chưa hoàn thành chặng 6</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-600">
            <span>Công thức phôi (BOM)</span>
            <FlaskConical className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 text-2xl font-bold tabular-nums text-slate-900">{formulas.length}</div>
          <div className="mt-1 text-xs text-slate-500">Định lượng chuẩn đang áp dụng</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-600">
            <span>Tổng bịch phôi quy đổi</span>
            <Box className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold tabular-nums text-slate-900">
              {stats.totalBags.toLocaleString("vi-VN")}
            </span>
            <span className="text-xs text-slate-500">bịch</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">Tổng sản lượng {stats.total} lô</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="admin-tabs grid w-full grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 sm:inline-flex sm:w-auto">
          <button
            type="button"
            onClick={() => {
              setTab("batches");
              void reload();
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              tab === "batches"
                ? "bg-brand text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Layers className="h-4 w-4" />
            Lô sản xuất ({batches.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("formulas")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              tab === "formulas"
                ? "bg-brand text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FlaskConical className="h-4 w-4" />
            Công thức phôi (BOM) ({formulas.length})
          </button>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto max-sm:[&>button]:flex-1">
          {tab === "batches" && (
            <Button variant="neutral" onClick={() => setTargetsOpen(true)}>
              <Thermometer className="h-4 w-4" />
              Ngưỡng môi trường
            </Button>
          )}
          {canCreate && (
            <Button
              onClick={() => {
                if (tab === "batches") setCreateOpen(true);
                else setFormulaCreateSignal((n) => n + 1);
              }}
            >
              <Plus className="h-4 w-4" />
              {tab === "batches" ? "Tạo Lô sản xuất" : "Tạo công thức"}
            </Button>
          )}
        </div>
      </div>

      {tab === "formulas" ? (
        <SubstrateFormulasView
          embedded
          canCreate={canCreate}
          canUpdate={canUpdate}
          canDelete={canDelete}
          batchCounts={batchCountsByFormula}
          openCreateSignal={formulaCreateSignal}
          onCreateHandled={() => setFormulaCreateSignal(0)}
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-3 shadow-sm sm:grid-cols-3 sm:px-4 xl:flex xl:flex-wrap xl:justify-between">
            {BATCH_STAGES.map((stage, idx) => {
              const isSelected = statusFilter === stage.code;
              const isLast = idx === BATCH_STAGES.length - 1;
              return (
                <div key={stage.code} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStatusFilter(isSelected ? "" : stage.code)}
                    className={`inline-flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-xs font-medium transition-colors ${
                      isSelected
                        ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                        : isLast
                          ? "text-emerald-700 hover:bg-emerald-50/60"
                          : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold ${
                        isSelected || isLast
                          ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                          : "border-slate-300 text-slate-500"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span>{stage.label}</span>
                  </button>
                  {!isLast && <ArrowRight className="hidden h-3.5 w-3.5 text-slate-300 xl:block" />}
                </div>
              );
            })}
          </div>

          {(error || actionError) && <Alert message={error ?? actionError ?? ""} />}

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
              <div className="relative min-w-0 basis-full sm:min-w-[240px] sm:flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm mã lô (VCD-...) hoặc công thức..."
                  className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-brand focus:outline-none"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand focus:outline-none"
              >
                <option value="">Tất cả 6 chặng</option>
                {BATCH_STAGES.map((stage) => (
                  <option key={stage.code} value={stage.code}>
                    {stage.label}
                  </option>
                ))}
              </select>
            </div>

            {loading && batches.length === 0 ? (
              <div className="space-y-3 p-4">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : filteredBatches.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">Chưa có lô sản xuất phù hợp.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="admin-list w-full min-w-[820px] text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Mã lô</th>
                      <th className="px-4 py-3">Công thức áp dụng</th>
                      <th className="px-4 py-3">Số bịch</th>
                      <th className="px-4 py-3">Chặng hiện tại</th>
                      <th className="px-4 py-3">Ngày bắt đầu</th>
                      <th className="px-5 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBatches.map((batch) => {
                      const idx = stageIndex(batch.status);
                      const pct = stagePercent(batch.status);
                      const isDone = batch.status === "say_lanh_dong_goi";
                      return (
                        <tr key={batch.id} className="hover:bg-slate-50/60">
                          <td data-label="Mã lô" className="px-5 py-3.5 font-mono font-semibold text-slate-900">
                            {batch.batchCode}
                          </td>
                          <td data-label="Công thức áp dụng" className="px-4 py-3.5 font-medium text-slate-800">
                            {batch.formulaName}
                          </td>
                          <td data-label="Số bịch" className="px-4 py-3.5 tabular-nums text-slate-800">
                            {batch.bagCount.toLocaleString("vi-VN")} bịch
                            {batch.rejectedBagCount > 0 && (
                              <div
                                className={
                                  batch.lossWarning
                                    ? "mt-1 inline-flex rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700"
                                    : "mt-1 text-xs text-slate-500"
                                }
                              >
                                Hao hụt {batch.lossRatePercent.toLocaleString("vi-VN")}%
                                {batch.lossWarning && " · vượt 3%"}
                              </div>
                            )}
                          </td>
                          <td data-label="Chặng hiện tại" className="px-4 py-3.5">
                            <div className="w-full max-w-48 space-y-1.5 md:w-48">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${stageBadgeClass(
                                    batch.status,
                                  )}`}
                                >
                                  {idx + 1}. {batch.statusLabel}
                                </span>
                                <span className="text-xs tabular-nums text-slate-500">{pct}%</span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="h-full rounded-full bg-brand transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td data-label="Ngày bắt đầu" className="px-4 py-3.5 tabular-nums text-slate-700">
                            {formatViDate(batch.startDate)}
                          </td>
                          <td data-actions="" className="whitespace-nowrap px-5 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {isDone ? (
                                <button
                                  type="button"
                                  onClick={() => setSelectedId(batch.id)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Hoàn tất
                                </button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="tonal"
                                  onClick={() => setSelectedId(batch.id)}
                                >
                                  Chuyển chặng
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </Button>
                              )}

                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <button
                                    type="button"
                                    aria-label="Tùy chọn"
                                    className="rounded-lg border border-slate-400 bg-slate-100 p-1.5 text-slate-800 shadow-sm hover:bg-slate-200"
                                  >
                                    <MoreHorizontal className="h-4 w-4" />
                                  </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => setSelectedId(batch.id)}>
                                    Xem chi tiết / Sửa
                                  </DropdownMenuItem>
                                  {canDelete && (
                                    <DropdownMenuItem
                                      onClick={() => setDeleting(batch)}
                                      className="text-red-600 focus:bg-red-50 focus:text-red-700"
                                    >
                                      Xóa lô
                                    </DropdownMenuItem>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/40 px-5 py-3 text-xs text-slate-500">
              <span>
                Hiển thị {filteredBatches.length} / {batches.length} lô sản xuất
              </span>
              {(search || statusFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("");
                  }}
                  className="underline hover:text-slate-800"
                >
                  Đưa về trạng thái rỗng
                </button>
              )}
            </div>
          </div>

          {targetsOpen && <ClimateTargetsModal canUpdate={canUpdate} onClose={() => setTargetsOpen(false)} />}

          {createOpen && (
            <BatchCreateModal
              formulas={formulas}
              options={options}
              onSubmit={create}
              onClose={() => setCreateOpen(false)}
            />
          )}

          {selectedBatch && (
            <BatchDetailModal
              batch={selectedBatch}
              options={options}
              canUpdate={canUpdate}
              canDelete={canDelete}
              onAddDiscard={addDiscard}
              onRemoveDiscard={removeDiscard}
              onLoadDiscardPhoto={loadDiscardPhoto}
              onRevertRejection={revertRejection}
              onAddHarvest={addHarvest}
              onRemoveHarvest={removeHarvest}
              onAddDryingRun={addDryingRun}
              onRemoveDryingRun={removeDryingRun}
              onUpdate={update}
              onAdvance={advance}
              onIssueMaterials={issueMaterials}
              onClose={() => setSelectedId(null)}
            />
          )}

          <ConfirmDialog
            cancelVariant="neutral"
            open={deleting !== null}
            title="Xóa lô sản xuất?"
            description={
              deleting
                ? `Cảnh báo: Lô “${deleting.batchCode}” đang ở chặng “${deleting.statusLabel}”. Toàn bộ định mức BOM, lịch sử chuyển chặng, phiếu hủy và ảnh của lô này sẽ bị xóa vĩnh viễn và không thể khôi phục.`
                : ""
            }
            loading={deleteLoading}
            onConfirm={() => void confirmDelete()}
            onCancel={() => setDeleting(null)}
          />
        </div>
      )}
    </div>
  );
}
