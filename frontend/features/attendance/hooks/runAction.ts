"use client";

import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import type { ActionResult } from "../types";

/** Chạy một thao tác, báo kết quả bằng toast và trả lỗi để form hiển thị. */
export async function runAction(action: () => Promise<string>, failTitle: string): Promise<ActionResult> {
  try {
    notify.success(await action());
    return { ok: true };
  } catch (e) {
    const error = errorMessage(e).replace(/^Value error, /, "");
    notify.error(failTitle, error);
    return { ok: false, error };
  }
}
