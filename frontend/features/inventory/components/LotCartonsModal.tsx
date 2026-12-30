"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { Skeleton } from "@/shared/ui/Skeleton";
import { TextField } from "@/shared/ui/TextField";
import { useLotCartons } from "../hooks/useLotCartons";
import type { InventoryLot } from "../types";

export interface LotCartonsModalProps {
  lot: InventoryLot;
  canUpdate: boolean;
  onClose: () => void;
}

const MAX_CARTONS = 1000;
const format = (value: number) => value.toLocaleString("vi-VN", { maximumFractionDigits: 6 });
const formatDate = (value: string | null) => (value ? value.split("-").reverse().join("/") : "chưa có");

export function LotCartonsModal({ lot, canUpdate, onClose }: LotCartonsModalProps) {
  const { data, error, saving, create, remove, sync } = useLotCartons(lot.id);
  const [perCarton, setPerCarton] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const units = Number(perCarton);
  const count = data && units > 0 ? Math.ceil(data.initialQuantity / units - 1e-9) : 0;
  const lastCarton = data && count > 0 ? data.initialQuantity - units * (count - 1) : 0;
  const hasCartons = Boolean(data?.cartons.length);
  const missing = [
    !lot.productionBatchId && "lô sản xuất",
    !lot.mfgDate && "ngày sản xuất",
    !lot.expiryDate && "hạn sử dụng",
  ].filter(Boolean);

  function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (count > 0 && count <= MAX_CARTONS) void create(units);
  }

  return (
    <Modal title={`Mã thùng (SSCC) · ${lot.lotCode}`} onClose={onClose} className="max-w-xl">
      <div className="space-y-4">
        <div className="text-sm text-slate-600">
          <p>
            {lot.productName} · số lượng nhập {format(lot.initialQuantity)} {lot.unit}
          </p>
          <p className="text-xs text-slate-500">
            Lô SX {lot.productionBatchCode ?? "chưa có"} · NSX {formatDate(lot.mfgDate)} · HSD{" "}
            {formatDate(lot.expiryDate)}
          </p>
        </div>
        {error && <Alert message={error} />}

        {data?.testCodes && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Mã thử nghiệm: hệ thống chưa khai mã doanh nghiệp GS1, không dán các mã này lên hàng bán ra.
          </p>
        )}

        {!data ? (
          !error && <Skeleton className="h-20 w-full" />
        ) : hasCartons ? (
          <>
            <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Thùng</th>
                    <th className="px-3 py-2">Mã SSCC</th>
                    <th className="px-3 py-2 text-right">Số lượng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.cartons.map((carton) => (
                    <tr key={carton.sscc}>
                      <td className="px-3 py-1.5 tabular-nums">
                        {carton.seq}/{data.cartons.length}
                      </td>
                      <td className="px-3 py-1.5 font-mono">{carton.sscc}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        {format(carton.quantity)} {data.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-sm text-slate-600">
              Truy xuất nguồn gốc (Dự án 3):{" "}
              {data.syncedAt
                ? `đã gửi lúc ${new Date(data.syncedAt).toLocaleString("vi-VN")}`
                : data.syncConfigured
                  ? "chưa gửi"
                  : "chưa cấu hình địa chỉ nhận, chưa gửi"}
            </p>
            {data.syncError && <Alert message={data.syncError} />}
          </>
        ) : missing.length > 0 ? (
          <p className="text-sm text-amber-700">
            Lô chưa có {missing.join(", ")}.{" "}
            {lot.productionBatchId
              ? "Bổ sung bằng “Sửa thông tin lô” rồi tạo mã."
              : "Mã thùng chỉ tạo cho thành phẩm nhập từ lô sản xuất."}
          </p>
        ) : !data.editable ? (
          <p className="text-sm text-amber-700">Lô đã xuất kho một phần, không tạo mã thùng được nữa.</p>
        ) : !canUpdate ? (
          <p className="text-sm text-slate-500">Lô này chưa có mã thùng.</p>
        ) : (
          <form id="carton-form" onSubmit={handleCreate}>
            <TextField
              label={`Số ${data.unit} mỗi thùng`}
              type="number"
              min="0.001"
              step="0.001"
              required
              autoFocus
              value={perCarton}
              onChange={(event) => setPerCarton(event.target.value)}
              hint={
                count > MAX_CARTONS
                  ? undefined
                  : count > 0
                    ? `${count} thùng, thùng cuối ${format(lastCarton)} ${data.unit}`
                    : "Mỗi thùng được cấp một mã SSCC 18 số"
              }
              error={count > MAX_CARTONS ? `Ra ${count} thùng, tối đa ${MAX_CARTONS}` : undefined}
            />
          </form>
        )}

        {confirmingDelete && (
          <p className="text-sm text-amber-700">
            Xóa cả {data?.cartons.length} mã thùng? Tem đã dán (nếu có) phải bỏ đi.
            {data?.syncedAt && " Dự án 3 vẫn giữ mã cũ cho tới khi bạn tạo và gửi mã mới."}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="neutral" onClick={onClose}>
            Đóng
          </Button>
          {canUpdate && hasCartons && data?.editable && (
            <Button
              type="button"
              variant="dangerSoft"
              disabled={saving}
              onClick={() => {
                if (!confirmingDelete) return setConfirmingDelete(true);
                setConfirmingDelete(false);
                void remove();
              }}
            >
              {confirmingDelete ? "Xác nhận xóa" : "Xóa mã thùng"}
            </Button>
          )}
          {canUpdate && hasCartons && data?.syncConfigured && (
            <Button type="button" variant="tonal" disabled={saving} onClick={() => void sync()}>
              {data.syncedAt ? "Gửi lại cho Dự án 3" : "Gửi sang Dự án 3"}
            </Button>
          )}
          {canUpdate && data && !hasCartons && data.editable && missing.length === 0 && (
            <Button type="submit" form="carton-form" disabled={saving || count === 0 || count > MAX_CARTONS}>
              {saving ? "Đang tạo..." : "Tạo mã thùng"}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
