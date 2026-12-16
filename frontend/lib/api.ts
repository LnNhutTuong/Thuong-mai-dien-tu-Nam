const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

// Access token giu trong bo nho (khong luu localStorage). Refresh token nam trong cookie HttpOnly.
let accessToken: string | null = null;

export type Me = { id: number; email: string; full_name: string; role: string; is_active: boolean };

async function raw(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (init.body) headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  return fetch(`${API}/api/v1${path}`, { ...init, headers, credentials: "include" });
}

export async function login(email: string, password: string): Promise<void> {
  const r = await raw("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.detail ?? "Đăng nhập thất bại");
  accessToken = (await r.json()).access_token;
}

async function refresh(): Promise<boolean> {
  const r = await raw("/auth/refresh", { method: "POST" });
  if (!r.ok) return false;
  accessToken = (await r.json()).access_token;
  return true;
}

// Goi API co tu dong refresh 1 lan khi 401
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  let r = await raw(path, init);
  if (r.status === 401 && (await refresh())) r = await raw(path, init);
  return r;
}

export async function logout(): Promise<void> {
  await raw("/auth/logout", { method: "POST" });
  accessToken = null;
}

export async function getMe(): Promise<Me | null> {
  if (!accessToken && !(await refresh())) return null;
  const r = await apiFetch("/auth/me");
  return r.ok ? r.json() : null;
}
