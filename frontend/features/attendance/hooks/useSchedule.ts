"use client";

import { REFRESH_MS } from "@/shared/useAutoRefresh";
import { assignShift, getSchedule, unassignShift } from "../service";
import { addDays } from "../time";
import type { AssignInput, Assignment } from "../types";
import { runAction } from "./runAction";
import { useLoad } from "./useLoad";

const NONE: Assignment[] = [];

/** Lịch ca của tuần bắt đầu từ thứ Hai `monday`. */
export function useSchedule(monday: string) {
  const { data, loading, error, reload } = useLoad(() => getSchedule(monday, addDays(monday, 6)), monday, REFRESH_MS.live);

  return {
    assignments: data ?? NONE,
    loading: loading && !data,
    error,
    async assign(input: AssignInput) {
      const result = await runAction(async () => {
        const { created, skipped } = await assignShift(input);
        return skipped ? `Đã xếp ${created} ca, ${skipped} ca đã có sẵn` : `Đã xếp ${created} ca`;
      }, "Xếp ca thất bại");
      if (result.ok) reload();
      return result;
    },
    async unassign(id: number) {
      const result = await runAction(async () => {
        await unassignShift(id);
        return "Đã bỏ ca";
      }, "Không bỏ được ca");
      if (result.ok) reload();
      return result;
    },
  };
}
