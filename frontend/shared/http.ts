// HTTP client dùng chung: gắn token, tự refresh khi 401, ném ApiError. Không chứa nghiệp vụ.
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

// Access token chỉ giữ trong bộ nhớ (không localStorage). Refresh token nằm trong cookie HttpOnly.
let accessToken: string | null = null;
let refreshInFlight: Promise<boolean> | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

function formatDetail(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        const msg = (item as { msg?: unknown }).msg;
        return typeof msg === "string" ? msg : "Dữ liệu không hợp lệ";
      })
      .join("; ");
  }
  return "Có lỗi xảy ra";
}

async function send(
  method: HttpMethod,
  path: string,
  body?: unknown,
  extraHeaders?: Record<string, string>,
): Promise<Response> {
  const headers = new Headers(extraHeaders);
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (accessToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }
  try {
    return await fetch(`${API_BASE}/api/v1${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: "include",
    });
  } catch {
    throw new ApiError(0, "Không kết nối được máy chủ");
  }
}

/** Xin access token mới từ refresh token trong cookie (gộp nhiều request 401 đồng thời). */
export async function refreshAccessToken(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    const res = await send("POST", "/auth/refresh").catch(() => null);
    if (!res || !res.ok) {
      accessToken = null;
      return false;
    }
    const data = (await res.json()) as { access_token: string };
    accessToken = data.access_token;
    return true;
  })().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

const NO_REFRESH_PATHS = new Set(["/auth/login", "/auth/refresh", "/auth/logout"]);

export async function apiRequest<T>(
  method: HttpMethod,
  path: string,
  body?: unknown,
  extraHeaders?: Record<string, string>,
): Promise<T> {
  let res = await send(method, path, body, extraHeaders);
  const hasExplicitAuth = Boolean(extraHeaders?.Authorization || extraHeaders?.authorization);
  if (
    res.status === 401 &&
    !hasExplicitAuth &&
    !NO_REFRESH_PATHS.has(path) &&
    (await refreshAccessToken())
  ) {
    res = await send(method, path, body, extraHeaders);
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { detail?: unknown } | null;
    throw new ApiError(res.status, formatDetail(data?.detail));
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Tải file nhị phân (Excel...) kèm token; lỗi trả về giống apiRequest. */
export async function apiDownload(path: string): Promise<Blob> {
  let res = await send("GET", path);
  if (res.status === 401 && (await refreshAccessToken())) res = await send("GET", path);
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { detail?: unknown } | null;
    throw new ApiError(res.status, formatDetail(data?.detail));
  }
  return res.blob();
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Có lỗi xảy ra";
}
