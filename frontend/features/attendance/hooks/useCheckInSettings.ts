"use client";

import { currentPosition, getSettings, rotateQr, updateSettings } from "../service";
import type { CheckInSettings, SettingsInput } from "../types";
import { runAction } from "./runAction";
import { useLoad } from "./useLoad";

export type SaveResult = { ok: true; settings: CheckInSettings } | { ok: false; error: string };

export function useCheckInSettings() {
  const { data: settings, loading, error, setData } = useLoad(getSettings, "settings");

  return {
    settings,
    loading: loading && !settings,
    error,
    locate: currentPosition,
    async save(input: SettingsInput): Promise<SaveResult> {
      let saved: CheckInSettings | undefined;
      const result = await runAction(async () => {
        saved = await updateSettings(input);
        setData(saved);
        return "Đã lưu cấu hình chấm công";
      }, "Lưu cấu hình thất bại");
      if (!result.ok) return result;
      return { ok: true, settings: saved! };
    },
    rotate: () =>
      runAction(async () => {
        setData(await rotateQr());
        return "Đã đổi mã QR. Hãy in và dán lại";
      }, "Đổi mã QR thất bại"),
  };
}
