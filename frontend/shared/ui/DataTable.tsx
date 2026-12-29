import type { ReactNode } from "react";

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  columns: readonly Column<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  emptyText?: string;
  /** Cột cuối bên phải, thường là các nút thao tác */
  actions?: (row: T) => ReactNode;
  rowClassName?: (row: T) => string;
}

export function DataTable<T>({
  columns, rows, rowKey, loading = false, emptyText = "Chưa có dữ liệu.", actions, rowClassName,
}: DataTableProps<T>) {
  if (loading) return <p className="text-sm text-gray-500">Đang tải...</p>;
  if (rows.length === 0) return <p className="text-sm text-gray-500">{emptyText}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="admin-list w-full text-left text-sm">
        <thead className="border-b text-gray-500">
          <tr>
            {columns.map((c) => (
              <th key={c.key} className="py-2 pr-3 font-medium">{c.header}</th>
            ))}
            {actions && <th />}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className={`border-b last:border-0 ${rowClassName?.(row) ?? ""}`}>
              {columns.map((c) => (
                <td key={c.key} data-label={c.header} className="py-2 pr-3">{c.render(row)}</td>
              ))}
              {actions && <td data-actions="" className="md:space-x-2 whitespace-nowrap text-right">{actions(row)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
