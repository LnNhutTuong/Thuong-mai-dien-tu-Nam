"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { useAutoRefresh } from "@/shared/useAutoRefresh";
import {
  addCertificate,
  createEmployee,
  deleteCertificate,
  deleteEmployee,
  getEmployees,
  updateCertificate,
  updateEmployee,
} from "../service";
import type { CertificateInput, Employee, EmployeeInput } from "../types";

export type ActionResult = { ok: true } | { ok: false; error: string };

export function useEmployees() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const discard = useAutoRefresh(getEmployees, (rows) => {
    setEmployees(rows);
    setError(null);
  });

  useEffect(() => {
    let active = true;
    getEmployees()
      .then((rows) => active && setEmployees(rows))
      .catch((e) => active && setError(errorMessage(e)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const run = useCallback(async (action: () => Promise<void>, success: string): Promise<ActionResult> => {
    try {
      await action();
      discard();
      notify.success(success);
      return { ok: true };
    } catch (e) {
      const msg = errorMessage(e).replace(/^Value error, /, "");
      notify.error("Thao tác nhân sự thất bại", msg);
      return { ok: false, error: msg };
    }
  }, [discard]);

  const replace = (next: Employee) =>
    setEmployees((rows) =>
      rows.some((r) => r.id === next.id) ? rows.map((r) => (r.id === next.id ? next : r)) : [...rows, next],
    );

  return {
    employees,
    loading,
    error,
    save: (id: number | null, input: EmployeeInput) =>
      run(async () => {
        replace(id === null ? await createEmployee(input) : await updateEmployee(id, input));
      }, id === null ? "Đã thêm nhân viên" : "Đã cập nhật hồ sơ"),
    remove: (id: number) =>
      run(async () => {
        await deleteEmployee(id);
        setEmployees((rows) => rows.filter((r) => r.id !== id));
      }, "Đã xóa hồ sơ"),
    saveCertificate: (employeeId: number, certificateId: number | null, input: CertificateInput) =>
      run(async () => {
        replace(
          certificateId === null
            ? await addCertificate(employeeId, input)
            : await updateCertificate(certificateId, input),
        );
      }, "Đã lưu chứng chỉ"),
    removeCertificate: (certificateId: number) =>
      run(async () => {
        replace(await deleteCertificate(certificateId));
      }, "Đã xóa chứng chỉ"),
  };
}
