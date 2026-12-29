"use client";

import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Bookmark,
  Boxes,
  History,
  MoreHorizontal,
  PackageCheck,
  Plus,
  QrCode,
  Search,
  TriangleAlert,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/DropdownMenu";
import { Skeleton } from "@/shared/ui/Skeleton";
import { formatViDate } from "../format";
import { useInventory } from "../hooks/useInventory";
import type { InventoryLot, ReceiveLotInput } from "../types";
import { EditLotModal } from "./EditLotModal";
import { FefoActionModal } from "./FefoActionModal";
import { LotCartonsModal } from "./LotCartonsModal";
import { LotLabelModal } from "./LotLabelModal";
import { LotPackagingModal } from "./LotPackagingModal";
import { ReceiveLotModal } from "./ReceiveLotModal";
import { ReservedActionModal } from "./ReservedActionModal";
import { StockAlertsPanel } from "./StockAlertsPanel";

const MOVEMENTS_PAGE_SIZE = 10;

type Tab = "lots" | "movements" | "alerts";

export interface InventoryViewProps {
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

function daysUntil(isoDate: string | null): number | null {
  if (!isoDate) return null;
  const target = new Date(`${isoDate}T00:00:00`).getTime();
  const today = new Date().setHours(0, 0, 0, 0); // ngày theo máy người dùng, không theo giờ UTC
  return Math.round((target - today) / 86400000);
}

export function InventoryView({ canCreate, canUpdate, canDelete }: InventoryViewProps) {
  const [tab, setTab] = useState<Tab>("lots");
  const {
    lots,
    movements,
    options,
    alerts,
    loading,
    error,
    receive,
    update,
    remove,
    issueFefo,
    reserveFefo,
    releaseReservation,
    consumeReserved,
    reload,
  } = useInventory();
  const [warehouseFilter, setWarehouseFilter] = useState("");
  const [search, setSearch] = useState("");
  const [movementsPage, setMovementsPage] = useState(1);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [fefoMode, setFefoMode] = useState<"issue" | "reserve" | null>(null);
  const [reservedAction, setReservedAction] = useState<{
    mode: "consume" | "release";
    lot: InventoryLot;
  } | null>(null);
  const [editing, setEditing] = useState<InventoryLot | null>(null);
  const [packagingLot, setPackagingLot] = useState<InventoryLot | null>(null);
  const [cartonLot, setCartonLot] = useState<InventoryLot | null>(null);
  const [labelLots, setLabelLots] = useState<InventoryLot[] | null>(null);
  const [checkedIds, setCheckedIds] = useState<number[]>([]);
  const [deleting, setDeleting] = useState<InventoryLot | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Trang Tổng quan mở thẳng tab Cảnh báo bằng ?tab=alerts
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "alerts") setTab("alerts");
  }, []);

  const movementsTotalPages = Math.max(1, Math.ceil(movements.length / MOVEMENTS_PAGE_SIZE));
  const currentMovementsPage = Math.min(movementsPage, movementsTotalPages);
  const paginatedMovements = useMemo(() => {
    const start = (currentMovementsPage - 1) * MOVEMENTS_PAGE_SIZE;
    return movements.slice(start, start + MOVEMENTS_PAGE_SIZE);
  }, [movements, currentMovementsPage]);

  // Nhập xong thành phẩm thì mở luôn tem QR để in và dán lên hộp
  async function handleReceive(input: ReceiveLotInput) {
    let created = null as InventoryLot | null;
    const result = await receive(input, (lot) => {
      created = lot;
    });
    if (result.ok && created?.productType === "finished_good") setLabelLots([created]);
    return result;
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    await remove(deleting.id);
    setDeleteLoading(false);
    setDeleting(null);
  }

  const stats = useMemo(() => {
    const uniqueProducts = new Set(lots.map((l) => l.productId)).size;
    const inboundCount = movements.filter((m) => m.movementType === "IN").length;
    return { totalLots: lots.length, uniqueProducts, inboundCount };
  }, [lots, movements]);

  const filteredLots = useMemo(() => {
    const q = search.trim().toLowerCase();
    return lots.filter((lot) => {
      if (warehouseFilter && String(lot.warehouseId) !== warehouseFilter) return false;
      if (
        q &&
        !lot.lotCode.toLowerCase().includes(q) &&
        !lot.sku.toLowerCase().includes(q) &&
        !lot.productName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [lots, warehouseFilter, search]);

  // Lô đã hết tồn hoặc bị xóa thì tự rời khỏi danh sách đang chọn
  const checked = lots.filter((lot) => checkedIds.includes(lot.id));
  const filteredIds = filteredLots.map((lot) => lot.id);
  const allChecked = filteredIds.length > 0 && filteredIds.every((id) => checkedIds.includes(id));

  function toggle(id: number) {
    setCheckedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Tồn kho &amp; Nhập kho theo lô</h1>
        <p className="mt-1 text-sm text-slate-500">
          Theo dõi tồn kho thực tế theo lô, vị trí kệ và Hạn sử dụng (ưu tiên FEFO)
        </p>
      </div>

      <div className="admin-metrics grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-600">
            <span>Lô đang có tồn</span>
            <Boxes className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 text-2xl font-bold tabular-nums text-slate-900">{stats.totalLots}</div>
          <div className="mt-1 text-xs text-slate-500">Sắp xếp theo HSD gần nhất (FEFO)</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-600">
            <span>Mặt hàng có tồn</span>
            <PackageCheck className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 text-2xl font-bold tabular-nums text-slate-900">{stats.uniqueProducts}</div>
          <div className="mt-1 text-xs text-slate-500">Đang lưu trữ trong các kho</div>
        </div>

        <button
          type="button"
          onClick={() => setTab("alerts")}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-colors hover:border-amber-300"
        >
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-600">
            <span>Cảnh báo tồn &amp; cận date</span>
            <TriangleAlert className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 text-2xl font-bold tabular-nums text-amber-700">
            {alerts.lowStock.length + alerts.nearExpiry.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {alerts.lowStock.length} thiếu hàng · {alerts.nearExpiry.length} lô dưới {alerts.nearExpiryDays} ngày
          </div>
        </button>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-600">
            <span>Phiếu nhập gần đây</span>
            <ArrowDownToLine className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 text-2xl font-bold tabular-nums text-slate-900">{stats.inboundCount}</div>
          <div className="mt-1 text-xs text-slate-500">Ghi nhận trong sổ cái biến động</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="admin-tabs grid w-full grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 sm:inline-flex sm:w-auto">
          <button
            type="button"
            onClick={() => setTab("lots")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              tab === "lots" ? "bg-brand text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Boxes className="h-4 w-4" />
            Tồn kho theo lô ({lots.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("movements")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              tab === "movements"
                ? "bg-brand text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <History className="h-4 w-4" />
            Lịch sử nhập / xuất ({movements.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("alerts")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              tab === "alerts" ? "bg-brand text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <TriangleAlert className="h-4 w-4" />
            Cảnh báo ({alerts.lowStock.length + alerts.nearExpiry.length})
          </button>
        </div>

        <div className="grid w-full grid-cols-2 items-center gap-2 sm:flex sm:w-auto sm:flex-wrap">
          {canUpdate && (
            <>
              <Button variant="tonal" onClick={() => setFefoMode("reserve")}>
                <Bookmark className="h-4 w-4" />
                Giữ chỗ FEFO
              </Button>
              <Button variant="tonal" onClick={() => setFefoMode("issue")}>
                <ArrowUpFromLine className="h-4 w-4" />
                Xuất kho FEFO
              </Button>
            </>
          )}
          {canCreate && (
            <Button className="col-span-full" onClick={() => setReceiveOpen(true)}>
              <Plus className="h-4 w-4" />
              Nhập kho theo lô
            </Button>
          )}
        </div>
      </div>

      {error && <Alert message={error} />}

      {tab === "alerts" ? (
        <StockAlertsPanel alerts={alerts} />
      ) : tab === "lots" ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
            <div className="relative min-w-0 basis-full sm:min-w-[240px] sm:flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm mã lô kho, SKU hoặc tên hàng hóa..."
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-brand focus:outline-none"
              />
            </div>
            <select
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand focus:outline-none"
            >
              <option value="">Tất cả kho</option>
              {options.warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} · {w.name}
                </option>
              ))}
            </select>
          </div>

          {checked.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-emerald-50/60 px-5 py-2.5 text-xs">
              <span className="font-semibold text-slate-800">Đã chọn {checked.length} lô</span>
              <Button size="sm" onClick={() => setLabelLots(checked)}>
                <QrCode className="h-3.5 w-3.5" />
                In tem QR
              </Button>
              <Button size="sm" variant="neutral" onClick={() => setCheckedIds([])}>
                Bỏ chọn
              </Button>
            </div>
          )}

          {loading && lots.length === 0 ? (
            <div className="space-y-3 p-4">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : filteredLots.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">Chưa có lô tồn kho nào.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="admin-list w-full min-w-[860px] text-left text-sm">
                <thead className="admin-selection border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="w-8 py-3 pl-5">
                      <label className="inline-flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          aria-label="Chọn tất cả lô đang hiện"
                          checked={allChecked}
                          onChange={() => setCheckedIds(allChecked ? [] : filteredIds)}
                        />
                        <span className="md:hidden">Chọn tất cả</span>
                      </label>
                    </th>
                    <th className="px-5 py-3">Mã lô kho</th>
                    <th className="px-4 py-3">Hàng hóa</th>
                    <th className="px-4 py-3">Kho / Kệ</th>
                    <th className="px-4 py-3">Tồn khả dụng</th>
                    <th className="px-4 py-3">Ngày nhập</th>
                    <th className="px-4 py-3">Hạn sử dụng (FEFO)</th>
                    {(canUpdate || canDelete) && <th className="px-5 py-3 text-right">Thao tác</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLots.map((lot) => {
                    const days = daysUntil(lot.expiryDate);
                    return (
                      <tr key={lot.id} className="hover:bg-slate-50/60">
                        <td data-label="Chọn" className="py-3.5 pl-5 md:w-8">
                          <input
                            type="checkbox"
                            aria-label={`Chọn lô ${lot.lotCode}`}
                            checked={checkedIds.includes(lot.id)}
                            onChange={() => toggle(lot.id)}
                          />
                        </td>
                        <td data-label="Mã lô kho" className="px-5 py-3.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-slate-900">{lot.lotCode}</span>
                            <button
                              type="button"
                              aria-label={`Tem QR lô ${lot.lotCode}`}
                              title="Xem và in tem QR"
                              onClick={() => setLabelLots([lot])}
                              className="grid shrink-0 place-items-center rounded-md border border-slate-300 bg-white p-1 text-slate-700 hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-800"
                            >
                              <QrCode className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {lot.productionBatchCode && (
                            <div className="text-xs text-emerald-700">
                              Từ lô SX: {lot.productionBatchCode}
                            </div>
                          )}
                          {lot.supplierName && (
                            <div className="text-xs text-slate-400">NCC: {lot.supplierName}</div>
                          )}
                          {lot.packagingIssued && <div className="text-xs text-emerald-700">Đã xuất bao bì</div>}
                          {lot.documentNo && (
                            <div className="text-xs text-slate-400">Chứng từ: {lot.documentNo}</div>
                          )}
                          {lot.unitCost !== null && (
                            <div className="text-xs text-slate-500">
                              Giá nhập: {lot.unitCost.toLocaleString("vi-VN")} đ/{lot.unit}
                            </div>
                          )}
                        </td>
                        <td data-label="Hàng hóa" className="px-4 py-3.5">
                          <div className="font-medium text-slate-900">{lot.productName}</div>
                          <div className="font-mono text-xs text-slate-500">{lot.sku}</div>
                          {lot.averageCost !== null && (
                            <div className="text-xs text-slate-500">
                              Giá vốn BQ: {lot.averageCost.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}{" "}
                              đ/{lot.unit}
                            </div>
                          )}
                        </td>
                        <td data-label="Kho / Kệ" className="px-4 py-3.5 text-slate-700">
                          {lot.warehouseName}
                          {lot.binCode ? ` · ${lot.binCode}` : ""}
                        </td>
                        <td data-label="Tồn khả dụng" className="px-4 py-3.5 tabular-nums">
                          <div>
                            <span className="font-semibold text-slate-900">{lot.availableQuantity.toLocaleString("vi-VN")}</span>{" "}
                            <span className="text-slate-500">{lot.unit}</span>
                          </div>
                          {lot.reservedQuantity > 0 && (
                            <div className="text-xs text-amber-700">
                              Giữ chỗ: {lot.reservedQuantity.toLocaleString("vi-VN")}
                            </div>
                          )}
                        </td>
                        <td data-label="Ngày nhập" className="px-4 py-3.5 tabular-nums text-slate-600">
                          {formatViDate(lot.receivedDate)}
                        </td>
                        <td data-label="Hạn sử dụng (FEFO)" className="px-4 py-3.5">
                          {!lot.expiryDate ? (
                            <Badge variant="muted">Không HSD</Badge>
                          ) : days !== null && days < 0 ? (
                            <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
                              Hết hạn ({formatViDate(lot.expiryDate)})
                            </span>
                          ) : days !== null &&
                            (lot.productType === "finished_good" ? days < alerts.nearExpiryDays : days <= 30) ? (
                            <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
                              Còn {days} ngày ({formatViDate(lot.expiryDate)})
                            </span>
                          ) : (
                            <Badge variant="success">{formatViDate(lot.expiryDate)}</Badge>
                          )}
                        </td>
                        {(canUpdate || canDelete) && (
                          <td data-actions="" className="whitespace-nowrap px-5 py-3.5 text-right">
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
                                {canUpdate && (
                                  <DropdownMenuItem onClick={() => setEditing(lot)}>
                                    Sửa thông tin lô
                                  </DropdownMenuItem>
                                )}
                                {canUpdate && lot.productType === "finished_good" && (
                                  <DropdownMenuItem onClick={() => setPackagingLot(lot)}>
                                    Bao bì đóng gói
                                  </DropdownMenuItem>
                                )}
                                {canUpdate && lot.productType === "finished_good" && (
                                  <DropdownMenuItem onClick={() => setCartonLot(lot)}>
                                    Mã thùng (SSCC)
                                  </DropdownMenuItem>
                                )}
                                {canUpdate && lot.reservedQuantity > 0 && (
                                  <>
                                    <DropdownMenuItem
                                      onClick={() => setReservedAction({ mode: "consume", lot })}
                                    >
                                      Xuất từ giữ chỗ
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() => setReservedAction({ mode: "release", lot })}
                                    >
                                      Hủy giữ chỗ
                                    </DropdownMenuItem>
                                  </>
                                )}
                                {canDelete &&
                                  !lot.packagingIssued &&
                                  lot.reservedQuantity === 0 &&
                                  lot.quantityOnHand === lot.initialQuantity && (
                                    <DropdownMenuItem
                                      onClick={() => setDeleting(lot)}
                                      className="text-red-600 focus:bg-red-50 focus:text-red-700"
                                    >
                                      Xóa lô nhập nhầm
                                    </DropdownMenuItem>
                                  )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/40 px-5 py-3 text-xs text-slate-500">
            <span>
              Hiển thị {filteredLots.length} / {lots.length} lô đang có tồn
            </span>
            {(search || warehouseFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setWarehouseFilter("");
                }}
                className="underline hover:text-slate-800"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {movements.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">Chưa có biến động kho nào.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="admin-list w-full min-w-[820px] text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Thời gian</th>
                    <th className="px-4 py-3">Loại</th>
                    <th className="px-4 py-3">Mã lô / Hàng hóa</th>
                    <th className="px-4 py-3">Kho</th>
                    <th className="px-4 py-3">Số lượng</th>
                    <th className="px-4 py-3">Tồn sau</th>
                    <th className="px-5 py-3">Người thực hiện</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedMovements.map((mv) => (
                    <tr key={mv.id} className="hover:bg-slate-50/60">
                      <td data-label="Thời gian" className="px-5 py-3 text-xs tabular-nums text-slate-600">
                        {new Date(mv.createdAt).toLocaleString("vi-VN")}
                      </td>
                      <td data-label="Loại" className="px-4 py-3">
                        <Badge
                          variant={
                            mv.movementType === "IN"
                              ? "success"
                              : mv.movementType === "RESERVE"
                                ? "brand"
                                : "default"
                          }
                        >
                          {mv.movementType === "IN"
                            ? "Nhập kho"
                            : mv.movementType === "OUT"
                              ? "Xuất kho"
                              : mv.movementType === "RESERVE"
                                ? "Giữ chỗ"
                                : mv.movementType === "RELEASE"
                                  ? "Hủy giữ chỗ"
                                  : mv.movementType}
                        </Badge>
                      </td>
                      <td data-label="Mã lô / Hàng hóa" className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-slate-900">
                          {mv.lotCode}
                        </div>
                        <div className="text-xs text-slate-600">
                          {mv.sku} · {mv.productName}
                        </div>
                      </td>
                      <td data-label="Kho" className="px-4 py-3 text-slate-700">{mv.warehouseName}</td>
                      <td
                        data-label="Số lượng"
                        className={`px-4 py-3 font-semibold tabular-nums ${
                          mv.movementType === "OUT" ? "text-red-600" : "text-emerald-700"
                        }`}
                      >
                        {mv.movementType === "OUT" ? "-" : mv.movementType === "IN" ? "+" : ""}
                        {mv.quantity.toLocaleString("vi-VN")} {mv.unit}
                      </td>
                      <td data-label="Tồn sau" className="px-4 py-3 tabular-nums text-slate-700">
                        {mv.balanceAfter.toLocaleString("vi-VN")} {mv.unit}
                      </td>
                      <td data-label="Người thực hiện" className="px-5 py-3 text-xs text-slate-600">{mv.createdByName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {movements.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/40 px-5 py-3 text-xs text-slate-500">
              <span>
                Hiển thị {(currentMovementsPage - 1) * MOVEMENTS_PAGE_SIZE + 1}–
                {Math.min(currentMovementsPage * MOVEMENTS_PAGE_SIZE, movements.length)} /{" "}
                {movements.length} dòng
              </span>
              {movementsTotalPages > 1 && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="neutral"
                    disabled={currentMovementsPage <= 1}
                    onClick={() => setMovementsPage((p) => Math.max(1, p - 1))}
                  >
                    Trước
                  </Button>
                  <span className="tabular-nums">
                    Trang {currentMovementsPage} / {movementsTotalPages}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="neutral"
                    disabled={currentMovementsPage >= movementsTotalPages}
                    onClick={() => setMovementsPage((p) => Math.min(movementsTotalPages, p + 1))}
                  >
                    Sau
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {receiveOpen && (
        <ReceiveLotModal
          options={options}
          onSubmit={handleReceive}
          onClose={() => setReceiveOpen(false)}
        />
      )}

      {fefoMode && (
        <FefoActionModal
          mode={fefoMode}
          lots={lots}
          options={options}
          onSubmit={fefoMode === "issue" ? issueFefo : reserveFefo}
          onClose={() => setFefoMode(null)}
        />
      )}

      {reservedAction && (
        <ReservedActionModal
          mode={reservedAction.mode}
          lot={reservedAction.lot}
          onSubmit={reservedAction.mode === "consume" ? consumeReserved : releaseReservation}
          onClose={() => setReservedAction(null)}
        />
      )}

      {packagingLot && (
        <LotPackagingModal
          lot={packagingLot}
          canUpdate={canUpdate}
          onChanged={reload}
          onClose={() => setPackagingLot(null)}
        />
      )}

      {labelLots && <LotLabelModal lots={labelLots} onClose={() => setLabelLots(null)} />}
      {cartonLot && (
        <LotCartonsModal lot={cartonLot} canUpdate={canUpdate} onClose={() => setCartonLot(null)} />
      )}

      {editing && (
        <EditLotModal
          lot={editing}
          options={options}
          onSubmit={update}
          onClose={() => setEditing(null)}
        />
      )}

      <ConfirmDialog
        cancelVariant="neutral"
        open={deleting !== null}
        title="Xóa lô kho nhập nhầm?"
        description={
          deleting
            ? `Lô “${deleting.lotCode}” (${deleting.productName}, ${deleting.quantityOnHand.toLocaleString("vi-VN")} ${deleting.unit}) chưa phát sinh xuất kho sẽ bị xóa cùng phiếu nhập tương ứng.`
            : ""
        }
        loading={deleteLoading}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
