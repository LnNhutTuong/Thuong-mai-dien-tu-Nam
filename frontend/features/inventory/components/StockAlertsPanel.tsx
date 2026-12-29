import type { StockAlerts } from "../types";

function formatViDate(isoDate: string): string {
  return isoDate.split("-").reverse().join("/");
}

const TABLE = "admin-list w-full min-w-[720px] text-left text-sm";
const HEAD = "border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500";
const CARD = "overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm";

export function StockAlertsPanel({ alerts }: { alerts: StockAlerts }) {
  return (
    <div className="space-y-4">
      <section className={CARD}>
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Dưới mức tồn tối thiểu ({alerts.lowStock.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Tính trên tồn khả dụng còn hạn, không gồm kho lỗi/hủy. Mức tối thiểu đặt ở trang Hàng hóa.
          </p>
        </div>
        {alerts.lowStock.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">Không có mặt hàng nào dưới mức tối thiểu.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className={TABLE}>
              <thead className={HEAD}>
                <tr>
                  <th className="px-5 py-3">Hàng hóa</th>
                  <th className="px-4 py-3">Tồn khả dụng</th>
                  <th className="px-4 py-3">Mức tối thiểu</th>
                  <th className="px-5 py-3">Còn thiếu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {alerts.lowStock.map((item) => (
                  <tr key={item.productId} className="hover:bg-slate-50/60">
                    <td data-label="Hàng hóa" className="px-5 py-3">
                      <div className="font-medium text-slate-900">{item.productName}</div>
                      <div className="font-mono text-xs text-slate-500">{item.sku}</div>
                    </td>
                    <td data-label="Tồn khả dụng" className="px-4 py-3 font-semibold tabular-nums text-red-700">
                      {item.availableQuantity.toLocaleString("vi-VN")} {item.unit}
                    </td>
                    <td data-label="Mức tối thiểu" className="px-4 py-3 tabular-nums text-slate-700">
                      {item.minStock.toLocaleString("vi-VN")} {item.unit}
                    </td>
                    <td data-label="Còn thiếu" className="px-5 py-3 tabular-nums text-slate-700">
                      {(item.minStock - item.availableQuantity).toLocaleString("vi-VN")} {item.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={CARD}>
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Thành phẩm còn dưới {alerts.nearExpiryDays} ngày hạn sử dụng ({alerts.nearExpiry.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Dùng để lên chương trình xả hàng hoặc combo. Lô đã hết hạn cần chuyển sang kho lỗi/hủy.
          </p>
        </div>
        {alerts.nearExpiry.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">Không có lô thành phẩm nào cận date.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className={TABLE}>
              <thead className={HEAD}>
                <tr>
                  <th className="px-5 py-3">Mã lô kho</th>
                  <th className="px-4 py-3">Hàng hóa</th>
                  <th className="px-4 py-3">Kho / Kệ</th>
                  <th className="px-4 py-3">Tồn</th>
                  <th className="px-4 py-3">Hạn sử dụng</th>
                  <th className="px-5 py-3">Còn lại</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {alerts.nearExpiry.map((lot) => (
                  <tr key={lot.lotId} className="hover:bg-slate-50/60">
                    <td data-label="Mã lô kho" className="px-5 py-3 font-mono font-semibold text-slate-900">{lot.lotCode}</td>
                    <td data-label="Hàng hóa" className="px-4 py-3">
                      <div className="font-medium text-slate-900">{lot.productName}</div>
                      <div className="font-mono text-xs text-slate-500">{lot.sku}</div>
                    </td>
                    <td data-label="Kho / Kệ" className="px-4 py-3 text-slate-700">
                      {lot.warehouseName}
                      {lot.binCode ? ` · ${lot.binCode}` : ""}
                    </td>
                    <td data-label="Tồn" className="px-4 py-3 tabular-nums text-slate-900">
                      {lot.quantityOnHand.toLocaleString("vi-VN")} {lot.unit}
                      {lot.reservedQuantity > 0 && (
                        <div className="text-xs text-amber-700">
                          Giữ chỗ: {lot.reservedQuantity.toLocaleString("vi-VN")}
                        </div>
                      )}
                    </td>
                    <td data-label="Hạn sử dụng" className="px-4 py-3 tabular-nums text-slate-600">{formatViDate(lot.expiryDate)}</td>
                    <td data-label="Còn lại" className="px-5 py-3">
                      {lot.daysLeft <= 0 ? (
                        <span className="inline-flex rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
                          Đã hết hạn
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
                          Còn {lot.daysLeft} ngày
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
