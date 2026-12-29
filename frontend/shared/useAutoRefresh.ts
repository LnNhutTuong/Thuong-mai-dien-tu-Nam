"use client";

import { useCallback, useEffect, useRef } from "react";

/** Khoảng cách tối thiểu giữa hai lượt, để `focus` và `visibilitychange` không gọi đúp. */
const MIN_GAP_MS = 2000;

/** Nhịp nạp ngầm, đổi ở đây là đổi cho mọi màn. */
export const REFRESH_MS = {
  /** Chấm công: cần thấy lượt quét từ điện thoại gần như ngay. */
  live: 3000,
  /** Đơn hàng, tồn kho, lô sản xuất: nhiều người cùng thao tác. */
  shared: 15000,
} as const;

export interface AutoRefreshOptions {
  /** Chu kỳ nạp khi tab đang hiện; bỏ trống thì chỉ nạp khi quay lại tab. */
  everyMs?: number;
  enabled?: boolean;
}

/**
 * Nạp ngầm khi quay lại tab, khi có mạng lại và theo chu kỳ lúc tab đang hiện.
 * Không bật "đang tải", không báo lỗi: lỗi thì giữ dữ liệu cũ, lượt sau thử lại.
 * Lượt trước chưa về thì không gọi thêm.
 *
 * Trả về `discard()`: gọi trước khi tự ghi dữ liệu mới (nạp lại, đổi bộ lọc, lưu xong)
 * để lượt nạp ngầm đang chạy không ghi đè bằng dữ liệu cũ.
 */
export function useAutoRefresh<T>(
  load: () => Promise<T>,
  apply: (data: T) => void,
  { everyMs, enabled = true }: AutoRefreshOptions = {},
): () => void {
  const latest = useRef({ load, apply });
  latest.current = { load, apply };
  const generation = useRef(0);
  const discard = useCallback(() => {
    generation.current += 1;
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    let running = false;
    let lastStart = Date.now();

    async function refresh() {
      if (running || document.visibilityState !== "visible") return;
      if (Date.now() - lastStart < MIN_GAP_MS) return;
      running = true;
      lastStart = Date.now();
      const started = generation.current;
      try {
        const data = await latest.current.load();
        if (alive && started === generation.current) latest.current.apply(data);
      } catch {
        // Giữ dữ liệu đang hiện, lượt sau thử lại
      } finally {
        running = false;
      }
    }

    const trigger = () => void refresh();
    const timer = everyMs ? window.setInterval(trigger, everyMs) : undefined;
    document.addEventListener("visibilitychange", trigger);
    window.addEventListener("focus", trigger);
    window.addEventListener("online", trigger);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", trigger);
      window.removeEventListener("focus", trigger);
      window.removeEventListener("online", trigger);
    };
  }, [enabled, everyMs]);

  return discard;
}
