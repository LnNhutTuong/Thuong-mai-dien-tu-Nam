"use client";

import { Pencil, Printer, Truck } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { canEditRecipient, canPick, canPrintLabel, isHeld, isSelfDelivery } from "../eligibility";
import { useIssueNote } from "../hooks/useIssueNote";
import { useShipScan } from "../hooks/useShipScan";
import type {
  ActionResult,
  Order,
  OrderRecipientInput,
  OrderReturnInput,
  ShippingProviderCode,
} from "../types";
import { IssueNotePanel } from "./IssueNotePanel";
import { OrderRecipientForm } from "./OrderRecipientForm";
import { OrderReturnForm } from "./OrderReturnForm";
import { ShipScanPanel } from "./ShipScanPanel";

const PROVIDER_NAMES: Record<ShippingProviderCode, string> = {
  ghtk: "GHTK",
  ghn: "GHN",
  viettelpost: "Viettel Post",
};

export interface OrderDetailModalProps {
  order: Order;
  canUpdate: boolean;
  canApprove: boolean;
  /** Quyền quét mã xác nhận lô: thủ kho hoặc người được sửa đơn. */
  canScan: boolean;
  onConfirm: (id: number) => Promise<ActionResult>;
  onCreateShipment: (id: number, provider: ShippingProviderCode) => Promise<ActionResult>;
  onShip: (id: number) => Promise<ActionResult>;
  onComplete: (id: number) => Promise<ActionResult>;
  onCancel: (id: number) => Promise<ActionResult>;
  onEditRecipient: (id: number, input: OrderRecipientInput) => Promise<ActionResult>;
  onReturn: (id: number, input: OrderReturnInput) => Promise<ActionResult>;
  onRefund: (id: number) => Promise<ActionResult>;
  onPrintPickList: (id: number) => void;
  onPrintLabel: (id: number) => void;
  onPrintIssueNote: (id: number, withDelivery: boolean) => void;
  onClose: () => void;
}

const money = (value: number) => `${value.toLocaleString("vi-VN")} đ`;

export function OrderDetailModal({
  order,
  canUpdate,
  canApprove,
  canScan,
  onConfirm,
  onCreateShipment,
  onShip,
  onComplete,
  onCancel,
  onEditRecipient,
  onReturn,
  onRefund,
  onPrintPickList,
  onPrintLabel,
  onPrintIssueNote,
  onClose,
}: OrderDetailModalProps) {
  const [returning, setReturning] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [provider, setProvider] = useState<ShippingProviderCode>("ghtk");
  const [confirmingShip, setConfirmingShip] = useState(false);

  async function runAction(fn: () => Promise<ActionResult>) {
    setBusy(true);
    await fn();
    setBusy(false);
  }

  // Xuất kho xong thì mở luôn khung in; tự giao cần thêm phiếu giao cho người đi giao
  async function exportOrder(fn: () => Promise<ActionResult>, withDelivery: boolean) {
    setBusy(true);
    const result = await fn();
    setBusy(false);
    setConfirmingShip(false);
    if (result.ok) onPrintIssueNote(order.id, withDelivery);
  }

  const editable = canUpdate && canEditRecipient(order);
  const missing = [
    !order.customerPhone && "số điện thoại",
    !order.shippingAddress && "địa chỉ giao",
  ]
    .filter(Boolean)
    .join(" và ");

  const held = isHeld(order);
  const awaitingShip = !held && (order.status === "confirmed" || order.status === "paid");
  const shipScan = useShipScan(order.id, awaitingShip);
  // Chưa biết trạng thái quét thì cũng khóa, tránh bấm xuất kho trước khi kịp kiểm tra
  const scanBlocked =
    awaitingShip && (!shipScan.data || (shipScan.data.required && !shipScan.data.complete));
  const shipped = order.status === "shipping" || order.status === "completed";
  const issueNote = useIssueNote(order.id, { enabled: awaitingShip, live: true });
  // Chưa lập phiếu xuất kho thì không xuất được, cả tự giao lẫn 3PL
  const exportBlocked =
    scanBlocked || (awaitingShip && (!issueNote.data || (issueNote.data.required && !issueNote.data.ready)));
  const canCreate3pl =
    canUpdate &&
    !held &&
    !order.trackingNo &&
    (order.status === "confirmed" || order.status === "paid");

  return (
    <Modal title={`Chi tiết đơn ${order.orderCode}`} onClose={onClose} className="max-w-3xl">
      <div className="space-y-4">
        {held && (
          <p role="alert" className="rounded-lg border border-rose-400 bg-rose-50 p-2.5 text-xs font-semibold text-rose-800">
            Đơn đặt từ web có giảm giá {money(order.discountAmount)}, trong khi web chưa có mã giảm giá. Không xác nhận và
            không xuất kho được. Hãy hủy đơn để trả hàng đang giữ về kho.
            {order.paymentStatus === "paid" && " Khách đã trả tiền, nhớ hoàn lại cho khách."}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm sm:grid-cols-4">
          <div>
            <div className="text-xs text-slate-500">Khách hàng</div>
            <div className="font-semibold text-slate-900">{order.customerName}</div>
            {order.customerPhone && <div className="text-xs text-slate-500">{order.customerPhone}</div>}
          </div>
          <div>
            <div className="text-xs text-slate-500">Kênh &amp; Thanh toán</div>
            <div className="font-medium text-slate-900">{order.orderTypeLabel}</div>
            <div className="text-xs text-slate-600">
              {order.paymentMethod.toUpperCase()} · {order.paymentStatusLabel}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Trạng thái</div>
            <Badge variant={order.status === "completed" || order.status === "paid" ? "success" : "brand"}>
              {order.statusLabel}
            </Badge>
          </div>
          <div>
            <div className="text-xs text-slate-500">Tổng thanh toán</div>
            <div className="font-bold tabular-nums text-slate-900">{money(order.totalAmount)}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          {(order.shippingAddress || editable) && (
            <div className="flex flex-wrap items-center gap-2">
              <span>
                <strong>Địa chỉ giao:</strong> {order.shippingAddress || "Chưa có"}
              </span>
              {editable && !editing && (
                <Button size="sm" variant={missing ? "primary" : "tonal"} onClick={() => setEditing(true)}>
                  <Pencil className="h-3.5 w-3.5" />
                  {missing ? "Thêm SĐT / địa chỉ" : "Sửa SĐT / địa chỉ"}
                </Button>
              )}
            </div>
          )}
          {isSelfDelivery(order) && (
            <div className="rounded-md bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800">
              Giao hàng nội bộ · Thu hộ COD:{" "}
              {order.paymentMethod === "cod" && order.paymentStatus !== "paid"
                ? `${order.totalAmount.toLocaleString("vi-VN")} đ`
                : "0 đ"}
            </div>
          )}
          {order.trackingNo && (
            <div className="rounded-md bg-emerald-50 px-2.5 py-1 font-mono font-semibold text-emerald-800">
              Vận đơn {order.shippingProvider?.toUpperCase()}: {order.trackingNo}
              {order.shippingStatusLabel ? ` · ${order.shippingStatusLabel}` : ""}
              {" · "}
              Thu hộ COD:{" "}
              {order.paymentMethod === "cod" && order.paymentStatus !== "paid"
                ? `${order.totalAmount.toLocaleString("vi-VN")} đ`
                : "0 đ"}
            </div>
          )}
        </div>

        {canUpdate && order.trackingNo && order.status === "shipping" && !order.isReturned && (
          <p className="rounded-lg border border-amber-400 bg-amber-50 p-2.5 text-xs text-amber-900">
            Muốn hủy vận đơn này: hủy trên app/web {order.shippingProvider?.toUpperCase()} trước, rồi bấm “Hoàn hàng”
            để trả hàng về kho. Hệ thống này không tự hủy bên hãng vận chuyển.
          </p>
        )}

        {editing && editable && (
          <OrderRecipientForm
            order={order}
            onSubmit={(input) => onEditRecipient(order.id, input)}
            onCancel={() => setEditing(false)}
          />
        )}

        {order.note && (
          <p className="break-words text-xs text-slate-600">
            <strong>Ghi chú:</strong> {order.note}
          </p>
        )}

        {(canPick(order) || canPrintLabel(order) || (shipped && !order.isReturned)) && (
          <div className="flex flex-wrap gap-2">
            {canPick(order) && (
              <Button size="sm" variant="tonal" onClick={() => onPrintPickList(order.id)}>
                <Printer className="h-3.5 w-3.5" />
                Phiếu nhặt hàng
              </Button>
            )}
            {shipped && !order.isReturned && (
              <Button size="sm" variant="tonal" onClick={() => onPrintIssueNote(order.id, false)}>
                <Printer className="h-3.5 w-3.5" />
                Phiếu xuất kho
              </Button>
            )}
            {(canPrintLabel(order) || (isSelfDelivery(order) && !order.isReturned)) && (
              <Button size="sm" variant="tonal" onClick={() => onPrintLabel(order.id)}>
                <Printer className="h-3.5 w-3.5" />
                In phiếu giao hàng nội bộ
              </Button>
            )}
          </div>
        )}

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="admin-list w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-3 py-2">Sản phẩm</th>
                <th className="px-3 py-2 text-right">SL</th>
                <th className="px-3 py-2 text-right">Đơn giá</th>
                <th className="px-3 py-2 text-right">Thành tiền</th>
                <th className="px-3 py-2">Lô kho (FEFO)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {order.items.map((item) => (
                <tr key={item.id}>
                  <td data-label="Sản phẩm" className="px-3 py-2">
                    <div className="font-medium text-slate-900">{item.productName}</div>
                    <div className="font-mono text-slate-500">
                      {item.sku}
                      {item.batchCode ? ` · Batch: ${item.batchCode}` : ""}
                    </div>
                  </td>
                  <td data-label="SL" className="px-3 py-2 text-right tabular-nums">
                    {item.quantity.toLocaleString("vi-VN")} {item.unit}
                  </td>
                  <td data-label="Đơn giá" className="px-3 py-2 text-right tabular-nums">
                    {item.unitPrice.toLocaleString("vi-VN")} đ
                  </td>
                  <td data-label="Thành tiền" className="px-3 py-2 text-right font-semibold tabular-nums">
                    {item.lineTotal.toLocaleString("vi-VN")} đ
                  </td>
                  <td data-label="Lô kho (FEFO)" className="px-3 py-2">
                    {item.allocations.length === 0 ? (
                      <span className="text-slate-400">Chưa giữ chỗ</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {item.allocations.map((a) => (
                          <span
                            key={a.id}
                            className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px]"
                          >
                            {a.lotCode}: {a.quantity} (
                            {a.status === "issued"
                              ? "Đã xuất"
                              : a.status === "restored"
                                ? "Đã hoàn kho"
                                : a.status === "discarded"
                                  ? "Hàng hỏng, không nhập lại"
                                  : a.status === "released"
                                    ? "Đã hủy"
                                  : "Giữ chỗ"}
                            )
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="ml-auto w-full max-w-64 space-y-1 text-xs tabular-nums text-slate-700">
          <div className="flex justify-between">
            <dt>Tạm tính</dt>
            <dd>{money(order.subtotalAmount)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Phí ship</dt>
            <dd>{money(order.shippingFee)}</dd>
          </div>
          {order.discountAmount > 0 && (
            <div className={`flex justify-between ${held ? "font-bold text-rose-700" : ""}`}>
              <dt>Giảm giá</dt>
              <dd>-{money(order.discountAmount)}</dd>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-200 pt-1 font-bold text-slate-900">
            <dt>Tổng</dt>
            <dd>{money(order.totalAmount)}</dd>
          </div>
        </dl>

        {awaitingShip && (
          <ShipScanPanel
            scan={shipScan.data}
            loadError={shipScan.error}
            canScan={canScan}
            onScan={shipScan.scan}
            onReload={() => void shipScan.reload()}
          />
        )}

        {awaitingShip && (
          <IssueNotePanel
            note={issueNote.data}
            loadError={issueNote.error}
            canCreate={canScan}
            scanDone={!scanBlocked}
            busy={busy}
            onCreate={() => void issueNote.create()}
            onPrint={() => onPrintIssueNote(order.id, false)}
            onReload={() => void issueNote.reload()}
          />
        )}

        {/* Tạo vận đơn 3PL 1 chạm (T09.4 & T10.5) */}
        {canCreate3pl && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
              <Truck className="h-4 w-4 text-emerald-700" />
              <span>Tạo vận đơn 3PL 1 chạm:</span>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as ShippingProviderCode)}
                className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
              >
                <option value="ghtk">GHTK (Giao Hàng Tiết Kiệm)</option>
                <option value="ghn">GHN (Giao Hàng Nhanh)</option>
                <option value="viettelpost">Viettel Post</option>
              </select>
            </div>
            <Button
              size="sm"
              disabled={busy || Boolean(missing) || confirmingShip || exportBlocked}
              onClick={() => setConfirmingShip(true)}
            >
              Tạo vận đơn &amp; Xuất kho
            </Button>
            {missing && (
              <p className="w-full text-xs text-amber-700">
                Đơn thiếu {missing}. Bấm “Thêm SĐT / địa chỉ” để bổ sung trước khi tạo vận đơn.
              </p>
            )}
            {confirmingShip && !missing && (
              <div
                role="alertdialog"
                aria-label="Xác nhận tạo vận đơn"
                className="w-full rounded-lg border border-amber-400 bg-amber-50 p-3 text-xs text-amber-900"
              >
                <p className="font-semibold">
                  Tạo vận đơn {PROVIDER_NAMES[provider]} cho đơn {order.orderCode}?
                </p>
                <p className="mt-1">
                  Kho sẽ bị trừ ngay. Sau đó không sửa được SĐT, địa chỉ, không hủy đơn được và không in được phiếu
                  nhặt hàng. Phiếu xuất kho vẫn in lại được.
                </p>
                <p className="mt-1 font-semibold">
                  Nếu bấm nhầm: hủy vận đơn trên app/web {PROVIDER_NAMES[provider]} trước, rồi bấm “Hoàn hàng” ở đây.
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={busy || exportBlocked}
                    onClick={() => void exportOrder(() => onCreateShipment(order.id, provider), false)}
                  >
                    {busy ? "Đang tạo..." : "Xác nhận tạo vận đơn"}
                  </Button>
                  <Button size="sm" variant="neutral" disabled={busy} onClick={() => setConfirmingShip(false)}>
                    Thôi
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {returning && (
          <OrderReturnForm
            order={order}
            onSubmit={(input) => onReturn(order.id, input)}
            onCancel={() => setReturning(false)}
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap gap-2">
            {canApprove && order.status === "pending" && (
              <Button disabled={busy || held} onClick={() => void runAction(() => onConfirm(order.id))}>
                Xác nhận đơn
              </Button>
            )}
            {canUpdate && (order.status === "confirmed" || order.status === "paid") && (
              <Button
                variant="tonal"
                disabled={busy || held || exportBlocked}
                onClick={() => void exportOrder(() => onShip(order.id), true)}
              >
                Xuất kho tự giao (không qua 3PL)
              </Button>
            )}
            {canUpdate && order.status === "shipping" && (
              <Button disabled={busy} onClick={() => void runAction(() => onComplete(order.id))}>
                Hoàn thành đơn
              </Button>
            )}
            {canUpdate && (order.status === "shipping" || order.status === "completed") && !returning && (
              <Button variant="tonal" disabled={busy} onClick={() => setReturning(true)}>
                Hoàn hàng
              </Button>
            )}
            {canUpdate && order.isReturned && order.paymentStatus === "paid" && (
              <Button disabled={busy} onClick={() => void runAction(() => onRefund(order.id))}>
                Đã trả lại tiền cho khách
              </Button>
            )}
            {canUpdate &&
              (order.status === "pending" ||
                order.status === "paid" ||
                order.status === "confirmed") && (
                <Button
                  variant="dangerSoft"
                  disabled={busy}
                  onClick={() => void runAction(() => onCancel(order.id))}
                >
                  Hủy đơn (Hoàn tồn kho)
                </Button>
              )}
          </div>
          <Button type="button" variant="neutral" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
    </Modal>
  );
}
