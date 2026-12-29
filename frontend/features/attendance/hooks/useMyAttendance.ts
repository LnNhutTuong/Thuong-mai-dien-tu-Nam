"use client";

import { currentPosition, getMyAttendance, punch } from "../service";
import { clock } from "../time";
import type { ActionResult } from "../types";
import { runAction } from "./runAction";
import { LIVE_REFRESH_MS, useLoad } from "./useLoad";

export type PunchResult = ActionResult & { message?: string };

/** Ca và công của người đang đăng nhập, kèm thao tác chấm vào/ra. */
export function useMyAttendance({ live = false } = {}) {
  const { data: me, loading, error, reload } = useLoad(getMyAttendance, "me", live ? LIVE_REFRESH_MS : undefined);

  async function scan(action: "check-in" | "check-out", token: string): Promise<PunchResult> {
    let message = "";
    const result = await runAction(async () => {
      const record = await punch(action, token, await currentPosition());
      message =
        action === "check-out"
          ? `Đã chấm ra lúc ${clock(record.checkOutAt ?? "")}`
          : `Đã chấm vào lúc ${clock(record.checkInAt)}`;
      return message;
    }, "Chấm công không thành công");
    reload();
    return result.ok ? { ok: true, message } : result;
  }

  return { me, loading, error, scan };
}
