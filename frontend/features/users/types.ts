export interface AccountDto {
  id: number;
  email: string;
  full_name: string;
  role: string;
  role_name: string;
  is_active: boolean;
  mfa_enabled: boolean;
  last_login: string | null;
}

export interface Account {
  id: number;
  email: string;
  fullName: string;
  role: string;
  roleName: string;
  isActive: boolean;
  mfaEnabled: boolean;
  lastLogin: string | null;
}

export interface AccountCreateInput {
  email: string;
  fullName: string;
  password: string;
  role: string;
}

export interface AccountUpdateInput {
  fullName?: string;
  role?: string;
  isActive?: boolean;
}

export interface CodeLabel {
  code: string;
  label: string;
}

export interface RoleDto {
  code: string;
  name: string;
  editable: boolean;
  user_count: number;
  permissions: string[];
}

export interface RoleMatrixDto {
  modules: CodeLabel[];
  actions: CodeLabel[];
  roles: RoleDto[];
}

export interface Role {
  code: string;
  name: string;
  editable: boolean;
  userCount: number;
  /** dạng "warehouse:view" */
  permissions: string[];
}

export interface RoleMatrix {
  modules: CodeLabel[];
  actions: CodeLabel[];
  roles: Role[];
}
