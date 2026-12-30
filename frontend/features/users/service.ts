import { apiRequest } from "@/shared/http";
import type {
  Account,
  AccountCreateInput,
  AccountDto,
  AccountUpdateInput,
  EmployeeOption,
  EmployeeOptionDto,
  RoleMatrix,
  RoleMatrixDto,
} from "./types";

function toAccount(d: AccountDto): Account {
  return {
    id: d.id,
    email: d.email,
    fullName: d.full_name,
    role: d.role,
    roleName: d.role_name,
    isActive: d.is_active,
    mfaEnabled: d.mfa_enabled,
    lastLogin: d.last_login,
    employeeId: d.employee_id,
    employeeCode: d.employee_code,
  };
}

function toMatrix(d: RoleMatrixDto): RoleMatrix {
  return {
    modules: d.modules,
    actions: d.actions,
    roles: d.roles.map((r) => ({
      code: r.code,
      name: r.name,
      editable: r.editable,
      userCount: r.user_count,
      permissions: r.permissions,
    })),
  };
}

export async function listAccounts(): Promise<Account[]> {
  return (await apiRequest<AccountDto[]>("GET", "/users")).map(toAccount);
}

export async function createAccount(input: AccountCreateInput): Promise<void> {
  await apiRequest<unknown>("POST", "/users", {
    email: input.email,
    full_name: input.fullName,
    employee_id: input.employeeId,
    password: input.password,
    role_code: input.role,
  });
}

export async function updateAccount(id: number, input: AccountUpdateInput): Promise<void> {
  await apiRequest<unknown>("PATCH", `/users/${id}`, {
    full_name: input.fullName,
    employee_id: input.employeeId,
    role_code: input.role,
    is_active: input.isActive,
  });
}

export async function resetAccountPassword(id: number, password: string): Promise<void> {
  await apiRequest<void>("POST", `/users/${id}/password`, { password });
}

export async function getRoleMatrix(): Promise<RoleMatrix> {
  return toMatrix(await apiRequest<RoleMatrixDto>("GET", "/users/roles"));
}

export async function saveRolePermissions(role: string, permissions: string[]): Promise<RoleMatrix> {
  return toMatrix(await apiRequest<RoleMatrixDto>("PUT", `/users/roles/${role}`, { permissions }));
}

export async function listEmployeeOptions(): Promise<EmployeeOption[]> {
  return (await apiRequest<EmployeeOptionDto[]>("GET", "/users/employee-options")).map((d) => ({
    id: d.id,
    code: d.code,
    fullName: d.full_name,
    email: d.email,
    position: d.position,
    userId: d.user_id,
  }));
}
