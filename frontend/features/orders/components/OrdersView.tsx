"use client";

import { CheckCircle2, ClipboardList, MoreHorizontal, Package, Plus, Search, Truck } from "lucide-react";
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
import { Skeleton } from "@/shared/ui/Skeleton";
import { useOrders } from "../hooks/useOrders";
import type { Order, OrderStatus } from "../types";
import { OrderCreateModal } from "./OrderCreateModal";
import { OrderDetailModal } from "./OrderDetailModal";

export interface OrdersViewProps {
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

function statusVariant(status: OrderStatus): "default" | "brand" | "success" | "muted" {
  if (status === "completed" || status === "paid") return "success";
  if (status === "confirmed" || status === "shipping") return "brand";
  if (status === "cancelled") return "muted";
  return "default";
}

export function OrdersView({ canCreate, canUpdate, canDelete }: OrdersViewProps) {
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
    remove,
  } = useOrders();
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
      if (statusFilter && o.status !== statusFilter) return false;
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Tổng đơn hàng</span>
            <ClipboardList className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 text-2xl font-bold tabular-nums text-slate-900">{stats.total}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Chờ xử lý</span>
            <Package className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 text-2xl font-bold tabular-nums text-slate-900">{stats.pending}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Đã thanh toán / Đang giao</span>
            <Truck className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 text-2xl font-bold tabular-nums text-slate-900">
            {stats.paid} / {stats.active}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Hoàn thành</span>
            <CheckCircle2 className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 text-2xl font-bold tabular-nums text-emerald-700">{stats.completed}</div>
        </div>
      </div>

      {error && <Alert message={error} />}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 px-5 py-3.5">
          <div className="relative min-w-[220px] flex-1">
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
          </select>
        </div>

        {loading && orders.length === 0 ? (
          <div className="space-y-3 p-4">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : filteredOrders.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">Không có đơn hàng phù hợp bộ lọc.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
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
                    <td className="px-5 py-3.5">
                      <div className="font-mono font-semibold text-slate-900">{order.orderCode}</div>
                      <div className="text-[11px] uppercase text-slate-400">{order.source}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-slate-900">{order.customerName}</div>
                      {order.customerPhone && (
                        <div className="text-xs text-slate-500">{order.customerPhone}</div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={order.channel === "b2b" ? "brand" : "default"}>
                        {order.orderTypeLabel}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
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
                    <td className="px-4 py-3.5 font-semibold tabular-nums text-slate-900">
                      {order.totalAmount.toLocaleString("vi-VN")} đ
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {order.trackingNo ? (
                        <div>
                          <div className="font-mono font-semibold text-slate-800">{order.trackingNo}</div>
                          <div className="text-[11px] uppercase text-slate-500">
                            {order.shippingProvider}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Chưa tạo</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={statusVariant(order.status)}>{order.statusLabel}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => setSelectedId(order.id)}>
                          Chi tiết / Xử lý
                        </Button>
                        {canDelete && order.status === "pending" && order.paymentStatus !== "paid" && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label="Thao tác khác"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                className="text-red-600"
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
          onConfirm={confirm}
          onCreateShipment={createShipment}
          onShip={ship}
          onComplete={complete}
          onCancel={cancel}
          onClose={() => setSelectedId(null)}
        />
      )}

      <ConfirmDialog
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
