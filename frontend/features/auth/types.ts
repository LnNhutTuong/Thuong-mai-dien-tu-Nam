// --- DTO: đúng hình dạng JSON backend trả về (snake_case) ---
export interface UserDto {
  id: number;
  email: string;
  full_name: string;
  role: string;
  role_name: string;
  is_active: boolean;
  permissions: string[];
}

export interface TokenDto {
  access_token: string;
  token_type: string;
}

// --- Type dùng trong UI (camelCase) ---
export interface SessionUser {
  id: number;
  email: string;
  fullName: string;
  role: string;
  roleName: string;
  isActive: boolean;
  permissions: string[]; // dạng "warehouse:view"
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
}

// Khớp backend app/core/rbac.py
export type PermissionModule = "ecom" | "batch" | "warehouse" | "hr" | "trace" | "finance";
export type PermissionAction = "view" | "create" | "update" | "delete" | "approve" | "export";
