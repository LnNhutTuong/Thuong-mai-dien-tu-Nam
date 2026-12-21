import { apiRequest, getAccessToken, refreshAccessToken, setAccessToken } from "@/shared/http";
import type { LoginInput, SessionUser, TokenDto, UserDto } from "./types";

let cachedUser: SessionUser | null = null;

function toSessionUser(dto: UserDto): SessionUser {
  return {
    id: dto.id,
    email: dto.email,
    fullName: dto.full_name,
    role: dto.role,
    roleName: dto.role_name,
    isActive: dto.is_active,
    permissions: dto.permissions,
  };
}

export async function login(input: LoginInput): Promise<void> {
  const token = await apiRequest<TokenDto>("POST", "/auth/login", input);
  setAccessToken(token.access_token);
  cachedUser = null;
  await fetchMe().catch(() => undefined);
}

export async function fetchMe(): Promise<SessionUser> {
  const user = toSessionUser(await apiRequest<UserDto>("GET", "/auth/me"));
  cachedUser = user;
  return user;
}

/** Khôi phục phiên: ưu tiên cache/accessToken đang có, chỉ gọi /auth/refresh khi cần. */
export async function restoreSession(): Promise<SessionUser | null> {
  if (cachedUser && getAccessToken()) {
    return cachedUser;
  }
  if (getAccessToken()) {
    try {
      return await fetchMe();
    } catch {
      cachedUser = null;
    }
  }
  if (!(await refreshAccessToken())) {
    cachedUser = null;
    return null;
  }
  return fetchMe();
}

export async function logout(): Promise<void> {
  try {
    await apiRequest<void>("POST", "/auth/logout");
  } finally {
    setAccessToken(null);
    cachedUser = null;
  }
}
