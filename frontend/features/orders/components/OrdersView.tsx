"use client";

import { CheckCircle2, ClipboardList, MoreHorizontal, Package, Plus, Printer, Search, Truck } from "lucide-react";
import { useMemo, useState } from "react";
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
import { Modal } from "@/shared/ui/Modal";
import { Skeleton } from "@/shared/ui/Skeleton";
import {
  canMerge,
  canPick,
  canPrintLabel,
  isHeld,
  isSelectable,
  isSelfDelivery,
  sameRecipient,
} from "../eligibility";
import { useOrders } from "../hooks/useOrders";
import type { Order, OrderStatus } from "../types";
import { OrderCreateModal } from "./OrderCreateModal";
import { OrderDetailModal } from "./OrderDetailModal";
import { IssueNoteModal } from "./IssueNoteModal";
import { PickListModal } from "./PickListModal";
import { ShippingLabelModal } from "./ShippingLabelModal";

export interface OrdersViewProps {
  canCreate: boolean;
  canUpdate: boolean;
  /** Được xác nhận (duyệt) đơn */
  canApprove: boolean;
  canScan: boolean;
  canDelete: boolean;
}

function statusVariant(status: OrderStatus): "default" | "brand" | "success" | "muted" {
  if (status === "completed" || status === "paid") return "success";
  if (status === "confirmed" || status === "shipping") return "brand";
  if (status === "cancelled") return "muted";
  return "default";
}

export function OrdersView({ canCreate, canUpdate, canApprove, canScan, canDelete }: OrdersViewProps) {
  const {
    orders,
    products,
    priceMap,
    loading,
    error,
    create,
    confirm,
    createShipment,
    ship,
    complete,
    cancel,
    merge,
    returnGoods,
    editRecipient,
    refund,
    remove,
  } = useOrders();
  const [checkedIds, setCheckedIds] = useState<number[]>([]);
  const [pickIds, setPickIds] = useState<number[] | null>(null);
  const [labelIds, setLabelIds] = useState<number[] | null>(null);
  const [issuePrint, setIssuePrint] = useState<{ id: number; withDelivery: boolean; reopen: boolean } | null>(null);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [merging, setMerging] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [channelFilter, setChannelFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<Order | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedId) ?? null,
    [orders, selectedId],
  );

  const stats = useMemo(() => {
    const pending = orders.filter((o) => o.status === "pending").length;
    const paid = orders.filter((o) => o.paymentStatus === "paid").length;
    const active = orders.filter((o) => o.status === "confirmed" || o.status === "shipping").length;
    const completed = orders.filter((o) => o.status === "completed").length;
    return { total: orders.length, pending, paid, active, completed };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter === "returned") {
        if (!o.isReturned) return false;
      } else if (statusFilter && (o.status !== statusFilter || o.isReturned)) return false;
      if (channelFilter && o.channel !== channelFilter) return false;
      if (paymentFilter && o.paymentStatus !== paymentFilter) return false;
      if (
        q &&
        !o.orderCode.toLowerCase().includes(q) &&
        !o.customerName.toLowerCase().includes(q) &&
        !(o.customerPhone ?? "").toLowerCase().includes(q) &&
        !(o.trackingNo ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [orders, statusFilter, channelFilter, paymentFilter, search]);

  // Đơn đã đổi trạng thái hoặc đã bị xóa thì tự rời khỏi danh sách đang chọn
  const checked = orders
    .filter((o) => checkedIds.includes(o.id) && isSelectable(o))
    .sort((a, b) => a.id - b.id);
  const selectableIds = filteredOrders.filter(isSelectable).map((o) => o.id);
  const allChecked = selectableIds.length > 0 && selectableIds.every((id) => checkedIds.includes(id));
  const mergeHint =
    checked.length < 2
      ? "Chọn từ 2 đơn để gộp"
      : !checked.every(canMerge)
        ? "Chỉ gộp đơn tạo trong ERP, chưa thu tiền, đang Mới tạo hoặc Đã xác nhận"
        : !sameRecipient(checked)
          ? "Các đơn phải cùng kênh, tên khách, số điện thoại và địa chỉ"
          : null;
  const pickable = checked.filter(canPick);
  const labelable = checked.filter(canPrintLabel);
  const labelOrders = orders.filter((o) => labelIds?.includes(o.id));
  const issueOrder = orders.find((o) => o.id === issuePrint?.id);

  function toggle(id: number) {
    setCheckedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  async function confirmMerge() {
    setMerging(true);
    const result = await merge(checked.map((o) => o.id));
    setMerging(false);
    setMergeOpen(false);
    if (result.ok) setCheckedIds([]);
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    await remove(deleting.id);
    setDeleteLoading(false);
    setDeleting(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Quản trị Đơn hàng (B2C / B2B)</h1>
          <p className="mt-1 text-sm text-slate-500">
            Lọc đơn B2C/B2B, đối soát thanh toán VietQR/VNPay/MoMo/COD, tạo vận đơn 3PL 1 chạm &amp; xuất kho FEFO
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Tạo đơn thủ công
          </Button>
        )}
      </div>

      <div className="admin-metrics grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-600">
            <span>Tổng đơn hàng</span>
            <ClipboardList className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 text-2xl font-bold tabular-nums text-slate-900">{stats.total}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-600">
            <span>Chờ xử lý</span>
            <Package className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 text-2xl font-bold tabular-nums text-slate-900">{stats.pending}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-600">
            <span>Đã thanh toán / Đang giao</span>
            <Truck className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 text-2xl font-bold tabular-nums text-slate-900">
            {stats.paid} / {stats.active}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-600">
            <span>Hoàn thành</span>
            <CheckCircle2 className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 text-2xl font-bold tabular-nums text-emerald-700">{stats.completed}</div>
        </div>
      </div>

      {error && <Alert message={error} />}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 px-5 py-3.5">
          <div className="relative min-w-0 basis-full sm:min-w-[220px] sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã đơn, SĐT, tên khách, mã vận đơn..."
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-brand focus:outline-none"
            />
          </div>
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand focus:outline-none"
          >
            <option value="">Tất cả kênh</option>
            <option value="b2c">B2C (Khách lẻ)</option>
            <option value="b2b">B2B (Đại lý / Sỉ)</option>
          </select>
          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand focus:outline-none"
          >
            <option value="">Thanh toán: Tất cả</option>
            <option value="paid">Đã thanh toán</option>
            <option value="unpaid">Chưa thanh toán</option>
            <option value="refunded">Đã hoàn tiền</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand focus:outline-none"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="pending">Mới tạo</option>
            <option value="paid">Đã thanh toán</option>
            <option value="confirmed">Đã xác nhận (Giữ chỗ)</option>
            <option value="shipping">Đang giao (Đã xuất kho)</option>
            <option value="completed">Hoàn thành</option>
            <option value="cancelled">Đã hủy</option>
            <option value="returned">Đã hoàn hàng</option>
          </select>
        </div>

        {checked.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-emerald-50/60 px-5 py-2.5 text-xs">
            <span className="font-semibold text-slate-800">Đã chọn {checked.length} đơn</span>
            {canUpdate && (
              <Button size="sm" disabled={Boolean(mergeHint)} onClick={() => setMergeOpen(true)}>
                Gộp đơn
              </Button>
            )}
            <Button
              size="sm"
              variant="tonal"
              disabled={pickable.length === 0}
              onClick={() => setPickIds(pickable.map((o) => o.id))}
            >
              Phiếu nhặt hàng ({pickable.length})
            </Button>
            <Button
              size="sm"
              variant="tonal"
              disabled={labelable.length === 0}
              onClick={() => setLabelIds(labelable.map((o) => o.id))}
            >
              In phiếu giao nội bộ ({labelable.length})
            </Button>
            <Button size="sm" variant="neutral" onClick={() => setCheckedIds([])}>
              Bỏ chọn
            </Button>
            {canUpdate && mergeHint && <span className="text-slate-500">{mergeHint}</span>}
          </div>
        )}

        {loading && orders.length === 0 ? (
          <div className="space-y-3 p-4">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : filteredOrders.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">Không có đơn hàng phù hợp bộ lọc.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-list w-full min-w-[960px] text-left text-sm">
              <thead className="admin-selection border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="w-8 py-3 pl-5">
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        aria-label="Chọn tất cả đơn đang hiện"
                        checked={allChecked}
                        disabled={selectableIds.length === 0}
                        onChange={() => setCheckedIds(allChecked ? [] : selectableIds)}
                      />
                      <span className="md:hidden">Chọn tất cả</span>
                    </label>
                  </th>
                  <th className="px-5 py-3">Mã đơn</th>
                  <th className="px-4 py-3">Khách hàng</th>
                  <th className="px-4 py-3">Kênh</th>
                  <th className="px-4 py-3">Thanh toán</th>
                  <th className="px-4 py-3">Tổng tiền</th>
                  <th className="px-4 py-3">Vận đơn 3PL</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/60">
                    <td data-label="Chọn" className="py-3.5 pl-5 md:w-8">
                      {isSelectable(order) && (
                        <input
                          type="checkbox"
                          aria-label={`Chọn đơn ${order.orderCode}`}
                          checked={checkedIds.includes(order.id)}
                          onChange={() => toggle(order.id)}
                        />
                      )}
                    </td>
                    <td data-label="Mã đơn" className="px-5 py-3.5">
                      <div className="font-mono font-semibold text-slate-900">{order.orderCode}</div>
                      <div className="text-[11px] uppercase text-slate-400">{order.source}</div>
                    </td>
                    <td data-label="Khách hàng" className="px-4 py-3.5">
                      <div className="font-medium text-slate-900">{order.customerName}</div>
                      {order.customerPhone && (
                        <div className="text-xs text-slate-500">{order.customerPhone}</div>
                      )}
                    </td>
                    <td data-label="Kênh" className="px-4 py-3.5">
                      <Badge variant={order.channel === "b2b" ? "brand" : "default"}>
                        {order.orderTypeLabel}
                      </Badge>
                    </td>
                    <td data-label="Thanh toán" className="px-4 py-3.5 text-xs">
                      <div className="font-medium uppercase text-slate-700">{order.paymentMethod}</div>
                      <span
                        className={
                          order.paymentStatus === "paid"
                            ? "font-semibold text-emerald-700"
                            : order.paymentStatus === "refunded"
                              ? "text-amber-700"
                              : "text-slate-500"
                        }
                      >
                        {order.paymentStatusLabel}
                      </span>
                    </td>
                    <td data-label="Tổng tiền" className="px-4 py-3.5 font-semibold tabular-nums text-slate-900">
                      {order.totalAmount.toLocaleString("vi-VN")} đ
                      {isHeld(order) && (
                        <div className="text-[11px] font-semibold text-rose-700">Giảm giá bất thường</div>
                      )}
                    </td>
                    <td data-label="Vận đơn 3PL" className="px-4 py-3.5 text-xs">
                      {order.trackingNo ? (
                        <div>
                          <div className="font-mono font-semibold text-slate-800">{order.trackingNo}</div>
                          <div className="text-[11px] uppercase text-slate-500">
                            {order.shippingProvider}
                          </div>
                        </div>
                      ) : isSelfDelivery(order) ? (
                        <div className="space-y-1">
                          <div className="font-semibold text-slate-800">Giao nội bộ</div>
                          {!order.isReturned && (
                            <Button
                              size="sm"
                              variant="tonal"
                              aria-label={`In phiếu giao đơn ${order.orderCode}`}
                              onClick={() => setIssuePrint({ id: order.id, withDelivery: true, reopen: false })}
                            >
                              <Printer className="h-3.5 w-3.5" />
                              In phiếu
                            </Button>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">Chưa tạo</span>
                      )}
                    </td>
                    <td data-label="Trạng thái" className="px-4 py-3.5">
                      <Badge variant={statusVariant(order.status)}>{order.statusLabel}</Badge>
                    </td>
                    <td data-actions="" className="whitespace-nowrap px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button size="sm" variant="tonal" onClick={() => setSelectedId(order.id)}>
                          Chi tiết / Xử lý
                        </Button>
                        {canDelete && order.status === "pending" && order.paymentStatus !== "paid" && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label="Thao tác khác"
                                className="rounded-lg border border-slate-400 bg-slate-100 p-1.5 text-slate-800 shadow-sm hover:bg-slate-200"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => setDeleting(order)}
                              >
                                Xóa đơn hàng
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {createOpen && (
        <OrderCreateModal
          products={products}
          priceMap={priceMap}
          onSubmit={create}
          onClose={() => setCreateOpen(false)}
        />
      )}

      {selectedOrder && (
        <OrderDetailModal
          order={selectedOrder}
          canUpdate={canUpdate}
          canApprove={canApprove}
          canScan={canScan}
          onConfirm={confirm}
          onCreateShipment={createShipment}
          onShip={ship}
          onComplete={complete}
          onCancel={cancel}
          onEditRecipient={editRecipient}
          onReturn={returnGoods}
          onRefund={refund}
          onPrintPickList={(id) => {
            setSelectedId(null);
            setPickIds([id]);
          }}
          onPrintLabel={(id) => {
            setSelectedId(null);
            setLabelIds([id]);
          }}
          onPrintIssueNote={(id, withDelivery) => {
            setSelectedId(null);
            setIssuePrint({ id, withDelivery, reopen: true });
          }}
          onClose={() => setSelectedId(null)}
        />
      )}

      {pickIds && <PickListModal orderIds={pickIds} onClose={() => setPickIds(null)} />}
      {issuePrint && issueOrder && (
        <IssueNoteModal
          order={issueOrder}
          withDelivery={issuePrint.withDelivery}
          onClose={() => {
            // đóng khung in thì quay lại đúng đơn đang xử lý
            if (issuePrint.reopen) setSelectedId(issuePrint.id);
            setIssuePrint(null);
          }}
        />
      )}
      {labelOrders.length > 0 && (
        <ShippingLabelModal orders={labelOrders} onClose={() => setLabelIds(null)} />
      )}

      {mergeOpen && (
        <Modal title="Gộp đơn" onClose={() => !merging && setMergeOpen(false)}>
          <p className="text-sm text-slate-600">
            Gộp {checked.map((o) => o.orderCode).join(", ")} vào đơn cũ nhất{" "}
            <strong>{checked[0]?.orderCode}</strong>. Các đơn còn lại chuyển sang Đã hủy và không tách
            lại được. Tồn kho đang giữ không đổi.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="neutral" disabled={merging} onClick={() => setMergeOpen(false)}>
              Thôi
            </Button>
            <Button disabled={merging || Boolean(mergeHint)} onClick={() => void confirmMerge()}>
              {merging ? "Đang gộp..." : "Gộp đơn"}
            </Button>
          </div>
        </Modal>
      )}

      <ConfirmDialog
        cancelVariant="neutral"
        open={Boolean(deleting)}
        title="Xóa đơn hàng"
        description={`Bạn có chắc muốn xóa đơn hàng ${deleting?.orderCode ?? ""}?`}
        confirmLabel="Xóa đơn"
        loading={deleteLoading}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
