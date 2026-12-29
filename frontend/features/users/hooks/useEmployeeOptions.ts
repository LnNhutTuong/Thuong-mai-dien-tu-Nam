"use client";

import { useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { listEmployeeOptions } from "../service";
import type { EmployeeOption } from "../types";

/** Hồ sơ đang làm việc để chọn chủ tài khoản. null = đang tải. */
export function useEmployeeOptions() {
  const [options, setOptions] = useState<EmployeeOption[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listEmployeeOptions()
      .then((rows) => active && setOptions(rows))
      .catch((e) => active && setError(errorMessage(e)));
    return () => {
      active = false;
    };
  }, []);

  return { options, error };
}
