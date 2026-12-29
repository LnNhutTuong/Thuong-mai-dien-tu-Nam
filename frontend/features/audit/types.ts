export interface AuditItemDto {
  id: number;
  created_at: string;
  user_name: string | null;
  user_email: string | null;
  action_label: string;
  entity_label: string;
  entity_id: string | null;
  ip: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

export interface AuditPageDto {
  items: AuditItemDto[];
  total: number;
  page: number;
  page_size: number;
}

export interface AuditItem {
  id: number;
  createdAt: string;
  userName: string | null;
  userEmail: string | null;
  actionLabel: string;
  entityLabel: string;
  entityId: string | null;
  ip: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

export interface AuditPage {
  items: AuditItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AuditFilterOptions {
  actors: { id: number; name: string; email: string }[];
  actions: { code: string; label: string }[];
}

export interface AuditQuery {
  dateFrom: string;
  dateTo: string;
  userId: string;
  action: string;
  page: number;
}

export interface ChainCheckDto {
  ok: boolean;
  checked: number;
  broken_id: number | null;
  checked_at: string;
}

export interface ChainCheck {
  ok: boolean;
  checked: number;
  brokenId: number | null;
  checkedAt: string;
}
