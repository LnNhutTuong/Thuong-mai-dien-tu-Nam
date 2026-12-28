"use client";

import { useEffect, useState } from "react";
import { getAccountOptions } from "../service";
import type { AccountOption } from "../types";

/** Danh sách tài khoản đăng nhập để gắn với hồ sơ. null = đang tải hoặc không được phép xem. */
export function useAccountOptions() {
  const [options, setOptions] = useState<AccountOption[] | null>(null);

  useEffect(() => {
    let active = true;
    getAccountOptions()
      .then((rows) => active && setOptions(rows))
      .catch(() => active && setOptions(null));
    return () => {
      active = false;
    };
  }, []);

  return options;
}
