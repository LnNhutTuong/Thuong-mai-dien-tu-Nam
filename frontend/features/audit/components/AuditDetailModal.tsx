"use client";

import { cn } from "@/lib/utils";
import { Modal } from "@/shared/ui/Modal";
import { fieldLabel, fieldValue, formatTime } from "../format";
import type { AuditItem } from "../types";

export function AuditDetailModal({ item, onClose }: { item: AuditItem; onClose: () => void }) {
  const { before, after } = item;
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])];
  const compare = before !== null && after !== null;
  const who = item.userName ?? "Hệ thống";

  return (
    <Modal
      title={item.actionLabel}
      description={`${formatTime(item.createdAt)}, ${who}${item.ip ? `, IP ${item.ip}` : ""}`}
      onClose={onClose}
      className="max-w-2xl"
    >
      {keys.length === 0 ? (
        <p className="text-sm text-slate-500">Thao tác này không lưu giá trị kèm theo.</p>
      ) : (
        <table className="w-full table-fixed text-left text-sm">
          <thead className="border-b text-slate-500">
            <tr>
              <th className="w-1/4 py-2 pr-3 font-medium">Trường</th>
              {before !== null && <th className="py-2 pr-3 font-medium">{compare ? "Trước" : "Giá trị đã xóa"}</th>}
              {after !== null && <th className="py-2 font-medium">{compare ? "Sau" : "Giá trị"}</th>}
            </tr>
          </thead>
          <tbody>
            {keys.map((key) => {
              const changed = compare && fieldValue(before[key]) !== fieldValue(after[key]);
              return (
                <tr key={key} className={cn("border-b align-top last:border-0", changed && "bg-amber-50")}>
                  <td className="break-words py-1.5 pr-3 text-slate-600">{fieldLabel(key)}</td>
                  {before !== null && <td className="break-words py-1.5 pr-3">{fieldValue(before[key])}</td>}
                  {after !== null && (
                    <td className={cn("break-words py-1.5", changed && "font-medium text-slate-900")}>
                      {fieldValue(after[key])}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Modal>
  );
}
