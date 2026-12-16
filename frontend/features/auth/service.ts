import { apiRequest, refreshAccessToken, setAccessToken } from "@/shared/http";
import type { LoginInput, SessionUser, TokenDto, UserDto } from "./types";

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
}

export async function fetchMe(): Promise<SessionUser> {
  return toSessionUser(await apiRequest<UserDto>("GET", "/auth/me"));
}

/** Khôi phục phiên sau khi tải lại trang (dùng refresh token trong cookie). Trả null nếu chưa đăng nhập. */
export async function restoreSession(): Promise<SessionUser | null> {
  if (!(await refreshAccessToken())) return null;
  return fetchMe();
}

export async function logout(): Promise<void> {
  try {
    await apiRequest<void>("POST", "/auth/logout");
  } finally {
    setAccessToken(null);
  }
}
