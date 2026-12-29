"use client";

import { REFRESH_MS } from "@/shared/useAutoRefresh";
import { getRecords, saveRecord } from "../service";
import type { AttendanceRecord, RecordInput } from "../types";
import { runAction } from "./runAction";
import { useLoad } from "./useLoad";

const NONE: AttendanceRecord[] = [];

export function useRecords(from: string, to: string) {
  const { data, loading, error, reload } = useLoad(() => getRecords(from, to), `${from}:${to}`, REFRESH_MS.live);

  return {
    records: data ?? NONE,
    loading: loading && !data,
    error,
    async save(id: number | null, input: RecordInput) {
      const result = await runAction(async () => {
        await saveRecord(id, input);
        return "Đã lưu công";
      }, "Lưu công thất bại");
      if (result.ok) reload();
      return result;
    },
  };
}
