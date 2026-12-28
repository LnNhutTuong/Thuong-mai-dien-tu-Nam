// --- DTO: đúng hình dạng JSON backend trả về (snake_case) ---
export interface UserDto {
  id: number;
  email: string;
  full_name: string;
  role: string;
  role_name: string;
  is_active: boolean;
  mfa_enabled: boolean;
  mfa_setup_required: boolean;
  permissions: string[];
}

export interface TokenDto {
  access_token: string | null;
  token_type: string;
  mfa_required: boolean;
  mfa_token: string | null;
}

export interface MfaSetupDto {
  secret: string;
  otpauth_uri: string;
}

// --- Type dùng trong UI (camelCase) ---
export interface SessionUser {
  id: number;
  email: string;
  fullName: string;
  role: string;
  roleName: string;
  isActive: boolean;
  mfaEnabled: boolean;
  mfaSetupRequired: boolean; // Super Admin/Kế toán chưa bật 2FA
  permissions: string[]; // dạng "warehouse:view"
}

export interface LoginResult {
  mfaRequired: boolean;
  mfaToken: string | null;
}

export interface MfaSetupInfo {
  secret: string;
  otpauthUri: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export type SessionStatus = "loading" | "authenticated" | "anonymous";

export interface SessionState {
  status: SessionStatus;
  user: SessionUser | null;
}

export interface SessionContextValue extends SessionState {
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

// Khớp backend app/core/rbac.py
export type PermissionModule = "ecom" | "batch" | "warehouse" | "hr" | "trace" | "finance";
export type PermissionAction = "view" | "create" | "update" | "delete" | "approve" | "export";
