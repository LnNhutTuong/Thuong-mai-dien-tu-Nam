import Link from "next/link";
import { useMemo } from "react";
import { formatDay, formatNumber, LOT_STATUS } from "../format";
import type { Stock } from "../types";
import { DonutChart } from "./charts/DonutChart";
import { CHART_COLORS } from "./charts/theme";
import { Panel } from "./Panel";

export function StockPanel({ stock }: { stock: Stock }) {
  const { lotCount, expiredCount, nearExpiryCount, defectiveCount } = stock;
  const segments = useMemo(
    () => [
      { key: "expired", label: LOT_STATUS.expired.label, value: expiredCount, color: CHART_COLORS.expired },
      { key: "near", label: LOT_STATUS.near_expiry.label, value: nearExpiryCount, color: CHART_COLORS.nearExpiry },
      {
        key: "ok",
        label: LOT_STATUS.ok.label,
        value: lotCount - expiredCount - nearExpiryCount - defectiveCount,
        color: CHART_COLORS.ok,
      },
      { key: "defective", label: LOT_STATUS.defective.label, value: defectiveCount, color: CHART_COLORS.defective },
    ],
    [lotCount, expiredCount, nearExpiryCount, defectiveCount],
  );

  return (
    <Panel title="Tồn kho theo lô" note="tồn hiện tại, không theo khoảng ngày">
      {stock.lots.length === 0 ? (
        <p className="text-sm text-slate-500">Kho đang trống. Lô hàng sẽ hiện ở đây sau phiếu nhập đầu tiên.</p>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 min-[1400px]:grid-cols-[18rem_minmax(0,1fr)]">
          <DonutChart segments={segments} totalLabel="lô còn hàng" formatValue={formatNumber} emptyText="Kho đang trống." />
          <div className="overflow-x-auto">
            <table className="admin-list w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">Lô</th>
                  <th className="py-2 pr-3 font-medium">Hàng hóa</th>
                  <th className="py-2 pr-3 font-medium">Kho</th>
                  <th className="py-2 pr-3 text-right font-medium">Tồn</th>
                  <th className="py-2 pr-3 text-right font-medium">Giữ chỗ</th>
                  <th className="py-2 pr-3 font-medium">Hạn dùng</th>
                  <th className="py-2 font-medium">Tình trạng</th>
                </tr>
              </thead>
              <tbody>
                {stock.lots.map((x) => (
                  <tr key={x.lotId} className="border-b border-slate-100 last:border-0">
                    <td data-label="Lô" className="py-2 pr-3">
                      <div className="whitespace-nowrap font-medium text-slate-900">{x.lotCode}</div>
                      {x.batchCode && <div className="text-xs text-slate-500">{x.batchCode}</div>}
                    </td>
                    <td data-label="Hàng hóa" className="py-2 pr-3 text-slate-700">{x.productName}</td>
                    <td data-label="Kho" className="py-2 pr-3 text-slate-600">{x.warehouseName}</td>
                    <td data-label="Tồn" className="whitespace-nowrap py-2 pr-3 text-right tabular-nums text-slate-900">
                      {formatNumber(x.quantityOnHand)} {x.unit}
                    </td>
                    <td data-label="Giữ chỗ" className="py-2 pr-3 text-right tabular-nums text-slate-600">
                      {x.reservedQuantity > 0 ? formatNumber(x.reservedQuantity) : "—"}
                    </td>
                    <td data-label="Hạn dùng" className="py-2 pr-3 tabular-nums text-slate-600">{x.expiryDate ? formatDay(x.expiryDate) : "—"}</td>
                    <td data-label="Tình trạng" className="py-2">
                      <span
                        className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${LOT_STATUS[x.status].className}`}
                      >
                        {LOT_STATUS[x.status].label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {stock.lotCount > 0 && (
        <p className="mt-3 text-xs text-slate-500">
          {stock.lots.length} / {stock.lotCount} lô còn hàng ·{" "}
          <Link href="/admin/inventory" className="font-medium text-brand hover:underline">
            Mở trang Tồn kho
          </Link>
        </p>
      )}
    </Panel>
  );
}
