"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { REFRESH_MS, useAutoRefresh } from "@/shared/useAutoRefresh";
import { getAuditFilters, getAuditLogs, verifyAuditChain } from "../service";
import type { AuditFilterOptions, AuditPage, AuditQuery, ChainCheck } from "../types";

const EMPTY: AuditQuery = { dateFrom: "", dateTo: "", userId: "", action: "", page: 1 };

export function useAuditLogs() {
  const [query, setQuery] = useState<AuditQuery>(EMPTY);
  const [data, setData] = useState<AuditPage | null>(null);
  const [options, setOptions] = useState<AuditFilterOptions>({ actors: [], actions: [] });
  const [error, setError] = useState<string | null>(null);
  const [check, setCheck] = useState<ChainCheck | null>(null);
  const [checking, setChecking] = useState(false);

  // chỉ tự nạp ở trang đầu: đang đọc trang sau mà dòng mới đẩy xuống thì rất khó theo
  const discard = useAutoRefresh(
    () => getAuditLogs(query),
    (next) => {
      setData(next);
      setError(null);
    },
    { everyMs: REFRESH_MS.shared, enabled: query.page === 1 },
  );

  useEffect(() => {
    let active = true;
    discard();
    getAuditLogs(query)
      .then((next) => {
        if (!active) return;
        setData(next);
        setError(null);
      })
      .catch((e) => {
        if (!active) return;
        setData(null);
        setError(errorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [query, discard]);

  useEffect(() => {
    let active = true;
    getAuditFilters()
      .then((next) => active && setOptions(next))
      .catch(() => undefined); // không có danh sách lọc vẫn xem được nhật ký
    return () => {
      active = false;
    };
  }, []);

  /** Đổi bộ lọc thì về trang đầu */
  const filter = useCallback((next: Partial<AuditQuery>) => setQuery((q) => ({ ...q, page: 1, ...next })), []);
  const reset = useCallback(() => setQuery(EMPTY), []);

  async function verify() {
    setChecking(true);
    try {
      setCheck(await verifyAuditChain());
    } catch (e) {
      notify.error("Không kiểm tra được", errorMessage(e));
    } finally {
      setChecking(false);
    }
  }

  return { query, data, options, error, check, checking, filter, reset, verify };
}
