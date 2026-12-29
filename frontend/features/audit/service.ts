import { apiRequest } from "@/shared/http";
import type {
  AuditFilterOptions,
  AuditPage,
  AuditPageDto,
  AuditQuery,
  ChainCheck,
  ChainCheckDto,
} from "./types";

export async function getAuditLogs(query: AuditQuery): Promise<AuditPage> {
  const params = new URLSearchParams({ page: String(query.page) });
  if (query.dateFrom) params.set("date_from", query.dateFrom);
  if (query.dateTo) params.set("date_to", query.dateTo);
  if (query.userId) params.set("user_id", query.userId);
  if (query.action) params.set("action", query.action);
  const dto = await apiRequest<AuditPageDto>("GET", `/audit-logs?${params.toString()}`);
  return {
    total: dto.total,
    page: dto.page,
    pageSize: dto.page_size,
    items: dto.items.map((d) => ({
      id: d.id,
      createdAt: d.created_at,
      userName: d.user_name,
      userEmail: d.user_email,
      actionLabel: d.action_label,
      entityLabel: d.entity_label,
      entityId: d.entity_id,
      ip: d.ip,
      before: d.before,
      after: d.after,
    })),
  };
}

export async function getAuditFilters(): Promise<AuditFilterOptions> {
  return apiRequest<AuditFilterOptions>("GET", "/audit-logs/filters");
}

export async function verifyAuditChain(): Promise<ChainCheck> {
  const dto = await apiRequest<ChainCheckDto>("GET", "/audit-logs/verify");
  return { ok: dto.ok, checked: dto.checked, brokenId: dto.broken_id, checkedAt: dto.checked_at };
}
