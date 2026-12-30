"use client";

import { Alert } from "@/shared/ui/Alert";
import { Skeleton } from "@/shared/ui/Skeleton";
import { usePickList } from "../hooks/usePickList";
import type { PickList } from "../types";
import { PrintModal } from "@/shared/ui/PrintModal";

const cell = "border border-slate-300 px-2 py-1.5 align-top";

function formatDate(value: string | null) {
  return value ? value.split("-").reverse().join("/") : "—";
}

function PickSheet({ pickList }: { pickList: PickList }) {
  return (
    <div className="text-xs text-slate-900">
      <div className="text-base font-bold">PHIẾU NHẶT HÀNG</div>
      <div className="mt-1">
        Mekong Green AI · Ngày {new Date().toLocaleDateString("vi-VN")} ·{" "}
        {pickList.orders.map((o) => `${o.orderCode} (${o.customerName})`).join(", ")}
      </div>
      <table className="mt-3 w-full border-collapse text-left">
        <thead>
          <tr>
            <th className={cell}>Kho · Kệ</th>
            <th className={cell}>Mã lô</th>
            <th className={cell}>HSD</th>
            <th className={cell}>Hàng hóa</th>
            <th className={cell}>Số lượng</th>
            <th className={cell}>Theo đơn</th>
            <th className={cell}>Đã lấy</th>
          </tr>
        </thead>
        <tbody>
          {pickList.lines.map((line) => (
            <tr key={line.lotId} style={{ breakInside: "avoid" }}>
              <td className={cell}>
                {line.warehouseName}
                <div className="font-semibold">{line.binCode ?? "Chưa xếp kệ"}</div>
              </td>
              <td className={`${cell} font-mono font-semibold`}>
                {line.lotCode}
                {line.batchCode && <div className="font-normal">Lô SX: {line.batchCode}</div>}
              </td>
              <td className={cell}>{formatDate(line.expiryDate)}</td>
              <td className={cell}>
                {line.productName}
                <div className="font-mono">{line.sku}</div>
              </td>
              <td className={`${cell} whitespace-nowrap text-sm font-bold`}>
                {line.quantity.toLocaleString("vi-VN")} {line.unit}
              </td>
              <td className={cell}>
                {line.orders.map((share) => (
                  <div key={share.orderCode} className="whitespace-nowrap">
                    {share.orderCode}: {share.quantity.toLocaleString("vi-VN")}
                  </div>
                ))}
              </td>
              <td className={`${cell} text-center text-base`}>☐</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-6 flex justify-between">
        <span>Người nhặt: ........................</span>
        <span>Người kiểm: ........................</span>
      </div>
    </div>
  );
}

export function PickListModal({ orderIds, onClose }: { orderIds: number[]; onClose: () => void }) {
  const { pickList, error } = usePickList(orderIds);

  return (
    <PrintModal title="Phiếu nhặt hàng" ready={Boolean(pickList)} onClose={onClose}>
      {error ? (
        <Alert message={error} />
      ) : pickList ? (
        <PickSheet pickList={pickList} />
      ) : (
        <Skeleton className="h-24 w-full" />
      )}
    </PrintModal>
  );
}
