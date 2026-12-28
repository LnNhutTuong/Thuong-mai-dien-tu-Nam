"use client";

import { useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { Skeleton } from "@/shared/ui/Skeleton";
import { useLotPackaging } from "../hooks/useLotPackaging";
import type { InventoryLot } from "../types";

export interface LotPackagingModalProps {
  lot: InventoryLot;
  canUpdate: boolean;
  onChanged: () => Promise<void>;
  onClose: () => void;
}

const format = (value: number) => value.toLocaleString("vi-VN", { maximumFractionDigits: 6 });

export function LotPackagingModal({ lot, canUpdate, onChanged, onClose }: LotPackagingModalProps) {
  const { data, error, saving, issue, giveBack } = useLotPackaging(lot.id, onChanged);
  const [confirmingReturn, setConfirmingReturn] = useState(false);
  const short = data?.items.some((i) => i.available !== null && i.available < i.quantity) ?? false;

  return (
    <Modal title={`Bao bì đóng gói · ${lot.lotCode}`} onClose={onClose} className="max-w-xl">
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          {lot.productName} · số lượng nhập {format(lot.initialQuantity)} {lot.unit}
        </p>
        {error && <Alert message={error} />}
        {!data ? (
          !error && <Skeleton className="h-20 w-full" />
        ) : !data.hasBom ? (
          <p className="text-sm text-amber-700">
            Thành phẩm này chưa khai BOM đóng gói. Khai ở trang Hàng hóa, tab BOM đóng gói.
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs text-slate-500">
              <tr>
                <th className="py-2">Bao bì</th>
                <th className="py-2 text-right">{data.issued ? "Đã xuất" : "Cần"}</th>
                {!data.issued && <th className="py-2 text-right">Còn trong kho</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((item) => (
                <tr key={item.sku}>
                  <td className="py-2">
                    {item.productName} <span className="font-mono text-xs text-slate-400">{item.sku}</span>
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {format(item.quantity)} {item.unit}
                  </td>
                  {item.available !== null && (
                    <td
                      className={`py-2 text-right tabular-nums ${item.available < item.quantity ? "font-semibold text-red-600" : "text-slate-500"}`}
                    >
                      {format(item.available)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {confirmingReturn && (
          <p className="text-sm text-amber-700">Cộng số bao bì trên trở lại đúng các lô đã trừ?</p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Đóng
          </Button>
          {canUpdate && data?.hasBom && !data.issued && (
            <Button type="button" disabled={saving || short} onClick={() => void issue()}>
              {saving ? "Đang xuất..." : "Xuất bao bì"}
            </Button>
          )}
          {canUpdate && data?.issued && (
            <Button
              type="button"
              variant="danger"
              disabled={saving}
              onClick={() => {
                if (!confirmingReturn) return setConfirmingReturn(true);
                setConfirmingReturn(false);
                void giveBack();
              }}
            >
              {confirmingReturn ? "Xác nhận hoàn lại" : "Hoàn lại (xuất nhầm)"}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
