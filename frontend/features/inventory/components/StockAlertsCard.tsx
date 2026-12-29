"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useStockAlerts } from "../hooks/useStockAlerts";

/** Thẻ tóm tắt cảnh báo tồn cho trang Tổng quan, bấm vào sang tab Cảnh báo của Tồn kho. */
export function StockAlertsCard() {
  const { alerts, error } = useStockAlerts();
  const count = alerts ? alerts.lowStock.length + alerts.nearExpiry.length : 0;

  return (
    <Link
      href="/admin/inventory?tab=alerts"
      className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-slate-300"
    >
      <div className="flex items-center gap-3">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-lg ${
            count > 0 ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-700"
          }`}
        >
          <TriangleAlert className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Cảnh báo tồn kho</h2>
          <p className="text-xs text-slate-500">
            {error
              ? "Chưa tải được cảnh báo"
              : !alerts
                ? "Đang tải..."
                : count === 0
                  ? "Không có cảnh báo nào"
                  : `${alerts.lowStock.length} mặt hàng dưới mức tối thiểu · ${alerts.nearExpiry.length} lô thành phẩm cận date`}
          </p>
        </div>
      </div>
    </Link>
  );
}
