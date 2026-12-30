"use client";

import { getActiveEmployees } from "../service";
import { useLoad } from "./useLoad";

/** Nhân viên đang làm, để chọn trong form xếp ca và nhập công. */
export function useActiveEmployees() {
  const { data: employees, error } = useLoad(getActiveEmployees, "employees");
  return { employees, error };
}
