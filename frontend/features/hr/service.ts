import { apiRequest } from "@/shared/http";
import type {
  AccountOption,
  AccountOptionDto,
  Certificate,
  CertificateDto,
  CertificateInput,
  Employee,
  EmployeeDto,
  EmployeeInput,
} from "./types";

function toCertificate(dto: CertificateDto): Certificate {
  return {
    id: dto.id,
    certType: dto.cert_type,
    name: dto.name,
    certificateNo: dto.certificate_no,
    issuer: dto.issuer,
    issuedDate: dto.issued_date,
    expiryDate: dto.expiry_date,
    note: dto.note,
    status: dto.status,
  };
}

function toEmployee(dto: EmployeeDto): Employee {
  return {
    id: dto.id,
    code: dto.code,
    fullName: dto.full_name,
    phone: dto.phone,
    email: dto.email,
    position: dto.position,
    specialty: dto.specialty,
    startDate: dto.start_date,
    endDate: dto.end_date,
    note: dto.note,
    isActive: dto.is_active,
    userId: dto.user_id,
    userEmail: dto.user_email,
    userRoleName: dto.user_role_name,
    userActive: dto.user_active,
    certificates: dto.certificates.map(toCertificate),
  };
}

function employeeBody(input: EmployeeInput) {
  return {
    full_name: input.fullName,
    phone: input.phone || null,
    email: input.email || null,
    position: input.position,
    specialty: input.specialty || null,
    start_date: input.startDate || null,
    end_date: input.endDate || null,
    note: input.note || null,
    user_id: input.userId,
  };
}

function certificateBody(input: CertificateInput) {
  return {
    cert_type: input.certType,
    name: input.certType === "other" ? input.name : null,
    certificate_no: input.certificateNo || null,
    issuer: input.issuer || null,
    issued_date: input.issuedDate,
    expiry_date: input.expiryDate || null,
    note: input.note || null,
  };
}

export async function getEmployees(): Promise<Employee[]> {
  return (await apiRequest<EmployeeDto[]>("GET", "/hr/employees")).map(toEmployee);
}

export async function getAccountOptions(): Promise<AccountOption[]> {
  const rows = await apiRequest<AccountOptionDto[]>("GET", "/hr/account-options");
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    fullName: r.full_name,
    roleName: r.role_name,
    employeeId: r.employee_id,
  }));
}

export async function createEmployee(input: EmployeeInput): Promise<Employee> {
  return toEmployee(await apiRequest<EmployeeDto>("POST", "/hr/employees", employeeBody(input)));
}

export async function updateEmployee(id: number, input: EmployeeInput): Promise<Employee> {
  return toEmployee(await apiRequest<EmployeeDto>("PUT", `/hr/employees/${id}`, employeeBody(input)));
}

export async function deleteEmployee(id: number): Promise<void> {
  await apiRequest<void>("DELETE", `/hr/employees/${id}`);
}

export async function addCertificate(employeeId: number, input: CertificateInput): Promise<Employee> {
  const path = `/hr/employees/${employeeId}/certificates`;
  return toEmployee(await apiRequest<EmployeeDto>("POST", path, certificateBody(input)));
}

export async function updateCertificate(id: number, input: CertificateInput): Promise<Employee> {
  return toEmployee(await apiRequest<EmployeeDto>("PUT", `/hr/certificates/${id}`, certificateBody(input)));
}

export async function deleteCertificate(id: number): Promise<Employee> {
  return toEmployee(await apiRequest<EmployeeDto>("DELETE", `/hr/certificates/${id}`));
}
