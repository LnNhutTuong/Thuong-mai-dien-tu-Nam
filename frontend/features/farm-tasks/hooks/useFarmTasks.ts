"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { REFRESH_MS, useAutoRefresh } from "@/shared/useAutoRefresh";
import { assignTask, cancelTask, completeTask, getTasks, simulateAlert, startTask } from "../service";
import type { ActionResult, SimulateInput, TaskList, TaskState } from "../types";
import { runAction } from "./runAction";

export function useFarmTasks(state: TaskState) {
  const [data, setData] = useState<(TaskList & { state: TaskState }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const load = useCallback(async () => ({ ...(await getTasks(state)), state }), [state]);
  // Phiếu khẩn phải hiện gần như ngay, nên nạp nhanh ở thẻ đang mở
  const discard = useAutoRefresh(
    load,
    (result) => {
      setData(result);
      setError(null);
    },
    { everyMs: state === "active" ? REFRESH_MS.live : REFRESH_MS.shared },
  );

  useEffect(() => {
    let alive = true;
    discard();
    load()
      .then((result) => {
        if (!alive) return;
        setData(result);
        setError(null);
      })
      .catch((e) => {
        if (!alive) return;
        const message = errorMessage(e);
        setError(message);
        notify.error("Không tải được phiếu việc", message);
      });
    return () => {
      alive = false;
    };
  }, [load, version, discard]);

  async function act(action: () => Promise<string>, failTitle: string): Promise<ActionResult> {
    const result = await runAction(action, failTitle);
    // Cả khi lỗi: thường là người khác vừa đổi phiếu, cần thấy trạng thái mới
    discard();
    setVersion((v) => v + 1);
    return result;
  }

  return {
    // Đang đổi thẻ thì chưa hiện dữ liệu của thẻ cũ
    list: data?.state === state ? data : null,
    canManage: data?.canManage ?? false,
    canSimulate: data?.canSimulate ?? false,
    canClaim: data?.canClaim ?? false,
    myEmployeeId: data?.myEmployeeId ?? null,
    error,
    start: (id: number) =>
      act(async () => {
        await startTask(id);
        return "Đã nhận việc";
      }, "Không nhận được việc"),
    complete: (id: number, note: string) =>
      act(async () => {
        await completeTask(id, note);
        return "Đã hoàn thành phiếu";
      }, "Không đóng được phiếu"),
    cancel: (id: number, note: string) =>
      act(async () => {
        await cancelTask(id, note);
        return "Đã hủy phiếu";
      }, "Không hủy được phiếu"),
    assign: (id: number, employeeId: number) =>
      act(async () => {
        await assignTask(id, employeeId);
        return "Đã giao việc";
      }, "Không giao được việc"),
    simulate: (input: SimulateInput) =>
      act(async () => {
        const r = await simulateAlert(input);
        if (!r.created) return `Cảnh báo trùng, đã gộp vào phiếu ${r.code}`;
        return r.assigneeName ? `${r.code}: giao cho ${r.assigneeName}` : `${r.code}: chưa có ai trực`;
      }, "Không tạo được cảnh báo"),
  };
}
