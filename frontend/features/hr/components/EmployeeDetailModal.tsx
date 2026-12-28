"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { certificateTitle, formatDate } from "../certificates";
import type { ActionResult } from "../hooks/useEmployees";
import { POSITION_LABELS, STATUS_LABELS, type Certificate, type CertificateInput, type Employee } from "../types";
import { CertificateBadge } from "./CertificateBadge";
import { CertificateForm } from "./CertificateForm";

export interface EmployeeDetailModalProps {
  employee: Employee;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onSaveCertificate: (certificateId: number | null, input: CertificateInput) => Promise<ActionResult>;
  onRemoveCertificate: (certificateId: number) => Promise<ActionResult>;
  onClose: () => void;
}

export function EmployeeDetailModal({
  employee,
  canCreate,
  canUpdate,
  canDelete,
  onEdit,
  onDelete,
  onSaveCertificate,
  onRemoveCertificate,
  onClose,
}: EmployeeDetailModalProps) {
  // undefined = đang đóng form, null = thêm mới
  const [editing, setEditing] = useState<Certificate | null | undefined>(undefined);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);

  const account = employee.userEmail
    ? `${employee.userEmail} · ${employee.userRoleName}${employee.userActive ? "" : " (đã khóa)"}`
    : "Không có";
  const rows: [string, string][] = [
    ["Vai trò chuyên môn", POSITION_LABELS[employee.position]],
    ["Chuyên môn", employee.specialty ?? "—"],
    ["Số điện thoại", employee.phone ?? "—"],
    ["Email liên hệ", employee.email ?? "—"],
    ["Ngày vào làm", formatDate(employee.startDate)],
    ["Ngày nghỉ việc", formatDate(employee.endDate)],
    ["Tài khoản đăng nhập", account],
    ["Ghi chú", employee.note ?? "—"],
  ];

  return (
    <Modal title={`${employee.fullName} · ${employee.code}`} onClose={onClose} className="max-w-2xl">
      <div className="space-y-4">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="break-words text-slate-900">{value}</dd>
            </div>
          ))}
        </dl>
        {/* đã nghỉ mà tài khoản vẫn mở là rủi ro, hồ sơ không tự khóa tài khoản */}
        {!employee.isActive && employee.userActive && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Nhân viên đã nghỉ nhưng tài khoản đăng nhập vẫn đang mở. Hãy báo quản trị khóa tài khoản.
          </p>
        )}

        <div className="space-y-2 border-t border-slate-100 pt-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-800">Chứng chỉ tập huấn</h3>
            {canCreate && editing === undefined && (
              <Button variant="tonal" size="sm" onClick={() => setEditing(null)}>
                <Plus className="h-4 w-4" />
                Thêm chứng chỉ
              </Button>
            )}
          </div>

          {employee.certificates.length === 0 ? (
            <p className="text-sm text-slate-500">Chưa có chứng chỉ nào.</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {employee.certificates.map((c) => (
                <li key={c.id} className="flex flex-wrap items-start justify-between gap-2 px-3 py-2">
                  <div className="min-w-0 text-sm">
                    <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                      {certificateTitle(c)}
                      <CertificateBadge status={c.status} label={STATUS_LABELS[c.status]} />
                    </p>
                    <p className="text-xs text-slate-500">
                      Cấp {formatDate(c.issuedDate)} · Hạn{" "}
                      {c.expiryDate ? formatDate(c.expiryDate) : "không thời hạn"}
                      {c.certificateNo && ` · Số ${c.certificateNo}`}
                      {c.issuer && ` · ${c.issuer}`}
                    </p>
                    {c.note && <p className="text-xs text-slate-500">{c.note}</p>}
                  </div>
                  <div className="flex gap-1.5">
                    {canUpdate && (
                      <Button variant="neutral" size="sm" onClick={() => setEditing(c)}>
                        <Pencil className="h-3.5 w-3.5" />
                        Sửa
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        variant="dangerSoft"
                        size="sm"
                        onClick={() => {
                          if (confirmingId !== c.id) return setConfirmingId(c.id);
                          setConfirmingId(null);
                          if (editing?.id === c.id) setEditing(undefined);
                          void onRemoveCertificate(c.id);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {confirmingId === c.id ? "Xác nhận xóa" : "Xóa"}
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {editing !== undefined && (
            <CertificateForm
              key={editing?.id ?? "new"}
              certificate={editing}
              onSubmit={(input) => onSaveCertificate(editing?.id ?? null, input)}
              onDone={() => setEditing(undefined)}
            />
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
          {canDelete && (
            <Button variant="dangerSoft" onClick={onDelete}>
              Xóa hồ sơ
            </Button>
          )}
          <Button variant="neutral" onClick={onClose}>
            Đóng
          </Button>
          {canUpdate && <Button onClick={onEdit}>Sửa hồ sơ</Button>}
        </div>
      </div>
    </Modal>
  );
}
