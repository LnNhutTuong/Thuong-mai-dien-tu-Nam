import { apiRequest, getAccessToken, refreshAccessToken, setAccessToken } from "@/shared/http";
import type {
  LoginInput,
  LoginResult,
  MfaSetupDto,
  MfaSetupInfo,
  SessionUser,
  TokenDto,
  UserDto,
} from "./types";

let cachedUser: SessionUser | null = null;

function toSessionUser(dto: UserDto): SessionUser {
  return {
    id: dto.id,
    email: dto.email,
    fullName: dto.full_name,
    role: dto.role,
    roleName: dto.role_name,
    isActive: dto.is_active,
    mfaEnabled: Boolean(dto.mfa_enabled),
    mfaSetupRequired: Boolean(dto.mfa_setup_required),
    permissions: dto.permissions,
  };
}

export async function login(input: LoginInput): Promise<LoginResult> {
  const token = await apiRequest<TokenDto>("POST", "/auth/login", input);
  if (token.mfa_required && token.mfa_token) {
    return { mfaRequired: true, mfaToken: token.mfa_token };
  }
  setAccessToken(token.access_token);
  cachedUser = null;
  await fetchMe().catch(() => undefined);
  return { mfaRequired: false, mfaToken: null };
}

export async function verifyMfaLogin(mfaToken: string, code: string): Promise<void> {
  const token = await apiRequest<TokenDto>("POST", "/auth/mfa/verify-login", {
    mfa_token: mfaToken,
    code,
  });
  setAccessToken(token.access_token);
  cachedUser = null;
  await fetchMe().catch(() => undefined);
}

export async function setupMfa(): Promise<MfaSetupInfo> {
  const dto = await apiRequest<MfaSetupDto>("POST", "/auth/mfa/setup");
  return { secret: dto.secret, otpauthUri: dto.otpauth_uri };
}

export async function enableMfa(code: string): Promise<SessionUser> {
  const user = toSessionUser(await apiRequest<UserDto>("POST", "/auth/mfa/enable", { code }));
  cachedUser = user;
  return user;
}

export async function disableMfa(password: string, code: string): Promise<SessionUser> {
  const user = toSessionUser(
    await apiRequest<UserDto>("POST", "/auth/mfa/disable", { password, code }),
  );
  cachedUser = user;
  return user;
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
