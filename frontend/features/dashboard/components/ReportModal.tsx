"use client";

import { PrintModal } from "@/shared/ui/PrintModal";
import { formatDay, formatKg, formatMoney, formatNumber, formatPercent, LOT_STATUS, periodTitle } from "../format";
import type { Dashboard } from "../types";
import { kpisOf } from "./KpiStrip";

const cell = "border border-slate-400 px-2 py-1";

function ReportTable({ title, headers, rows }: { title: string; headers: string[]; rows: string[][] }) {
  if (rows.length === 0) return null;
  return (
    <div>
      <h3 className="mb-1 mt-4 font-semibold">{title}</h3>
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h} className={`${cell} text-left`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.join("|")} className="break-inside-avoid">
              {row.map((value, i) => (
                <td key={headers[i]} className={cell}>
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Bản in của trang Tổng quan; chọn "Lưu thành PDF" trong hộp thoại in. Chỉ gồm các phần được phép xuất. */
export function ReportModal({ data, onClose }: { data: Dashboard; onClose: () => void }) {
  const can = (section: "revenue" | "stock" | "batches") => data.exportSections.includes(section);
  const visible: Dashboard = {
    ...data,
    revenue: can("revenue") ? data.revenue : null,
    stock: can("stock") ? data.stock : null,
    harvest: can("batches") ? data.harvest : null,
    cleanRate: can("batches") ? data.cleanRate : null,
  };
  const { revenue, stock, harvest, cleanRate, granularity } = visible;

  return (
    <PrintModal title="Báo cáo tổng quan (PDF)" ready onClose={onClose}>
      <div className="text-sm text-slate-900">
        <div className="text-base font-bold">BÁO CÁO TỔNG QUAN · Mekong Green AI</div>
        <div>
          Từ {formatDay(data.dateFrom)} đến {formatDay(data.dateTo)}
        </div>
        <ReportTable
          title="Chỉ tiêu"
          headers={["Chỉ tiêu", "Giá trị"]}
          rows={[
            ...kpisOf(visible).map((k) => [k.label, k.value]),
            ...(stock
              ? [
                  ["Số lô còn hàng", formatNumber(stock.lotCount)],
                  ["Lô cận date / hết hạn", `${stock.nearExpiryCount} / ${stock.expiredCount}`],
                ]
              : []),
          ]}
        />
        {revenue && (
          <>
            <ReportTable
              title="Doanh thu"
              headers={["Thời gian", "B2C", "B2B", "Tổng"]}
              rows={revenue.series
                .filter((p) => p.b2c + p.b2b > 0)
                .map((p) => [
                  periodTitle(p.periodStart, granularity),
                  formatMoney(p.b2c),
                  formatMoney(p.b2b),
                  formatMoney(p.b2c + p.b2b),
                ])}
            />
            <ReportTable
              title="Bán chạy"
              headers={["SKU", "Tên hàng", "Số lượng", "Tiền hàng"]}
              rows={revenue.topProducts.map((p) => [
                p.sku,
                p.productName,
                `${formatNumber(p.quantity)} ${p.unit}`,
                formatMoney(p.amount),
              ])}
            />
          </>
        )}
        {harvest && (
          <ReportTable
            title="Thu hoạch"
            headers={["Thời gian", "Nấm tươi", "Nấm khô"]}
            rows={harvest.series
              .filter((p) => p.freshKg + p.dryKg > 0)
              .map((p) => [periodTitle(p.periodStart, granularity), formatKg(p.freshKg), formatKg(p.dryKg)])}
          />
        )}
        {cleanRate && (
          <ReportTable
            title={
              cleanRate.batchCount > cleanRate.batches.length
                ? `Sạch mốc theo lô (${cleanRate.batches.length} / ${cleanRate.batchCount} lô tỷ lệ sạch thấp nhất; đủ danh sách trong file Excel)`
                : "Sạch mốc theo lô"
            }
            headers={["Lô", "Chặng", "Bịch loại", "Tỷ lệ sạch"]}
            rows={cleanRate.batches.map((b) => [
              b.batchCode,
              b.statusLabel,
              `${b.rejectedBagCount} / ${b.bagCount}`,
              formatPercent(b.cleanPercent),
            ])}
          />
        )}
        {stock && (
          <ReportTable
            title={`Tồn kho theo lô (${stock.lots.length} / ${stock.lotCount} lô cần chú ý trước; đủ danh sách trong file Excel)`}
            headers={["Lô", "Hàng hóa", "Kho", "Tồn", "Hạn dùng", "Tình trạng"]}
            rows={stock.lots.map((x) => [
              x.lotCode,
              x.productName,
              x.warehouseName,
              `${formatNumber(x.quantityOnHand)} ${x.unit}`,
              x.expiryDate ? formatDay(x.expiryDate) : "—",
              LOT_STATUS[x.status].label,
            ])}
          />
        )}
      </div>
    </PrintModal>
  );
}
