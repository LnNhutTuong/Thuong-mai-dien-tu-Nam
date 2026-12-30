export interface AccountDto {
  id: number;
  email: string;
  full_name: string;
  role: string;
  role_name: string;
  is_active: boolean;
  mfa_enabled: boolean;
  last_login: string | null;
  employee_id: number | null;
  employee_code: string | null;
}

export interface EmployeeOptionDto {
  id: number;
  code: string;
  full_name: string;
  email: string | null;
  position: string;
  user_id: number | null;
}

export interface EmployeeOption {
  id: number;
  code: string;
  fullName: string;
  email: string | null;
  position: string;
  userId: number | null;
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
  employeeId: number | null;
  employeeCode: string | null;
}

export interface AccountCreateInput {
  email: string;
  /** null khi tài khoản gắn hồ sơ nhân viên: tên lấy từ hồ sơ */
  fullName: string | null;
  employeeId: number | null;
  password: string;
  role: string;
}

export interface AccountUpdateInput {
  fullName?: string;
  /** null = gỡ khỏi hồ sơ; không gửi = giữ nguyên */
  employeeId?: number | null;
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
