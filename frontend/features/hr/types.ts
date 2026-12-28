// --- DTO: đúng hình dạng JSON backend trả về (snake_case) ---
export type Position =
  | "farm_manager"
  | "farm_technician"
  | "warehouse_keeper"
  | "sales"
  | "accountant_qc"
  | "worker"
  | "intern"
  | "other";

export type CertificateType = "food_safety" | "gacp_who" | "other";
export type CertificateStatus = "valid" | "expiring" | "expired";

export interface CertificateDto {
  id: number;
  cert_type: CertificateType;
  name: string | null;
  certificate_no: string | null;
  issuer: string | null;
  issued_date: string;
  expiry_date: string | null;
  note: string | null;
  status: CertificateStatus;
}

export interface EmployeeDto {
  id: number;
  code: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  position: Position;
  specialty: string | null;
  start_date: string | null;
  end_date: string | null;
  note: string | null;
  is_active: boolean;
  user_id: number | null;
  user_email: string | null;
  user_role_name: string | null;
  user_active: boolean | null;
  certificates: CertificateDto[];
}

export interface AccountOptionDto {
  id: number;
  email: string;
  full_name: string;
  role_name: string;
  employee_id: number | null;
}

// --- Type dùng trong UI (camelCase) ---
export interface Certificate {
  id: number;
  certType: CertificateType;
  name: string | null;
  certificateNo: string | null;
  issuer: string | null;
  issuedDate: string;
  expiryDate: string | null;
  note: string | null;
  status: CertificateStatus;
}

export interface Employee {
  id: number;
  code: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  position: Position;
  specialty: string | null;
  startDate: string | null;
  endDate: string | null;
  note: string | null;
  isActive: boolean;
  userId: number | null;
  userEmail: string | null;
  userRoleName: string | null;
  userActive: boolean | null;
  certificates: Certificate[];
}

export interface AccountOption {
  id: number;
  email: string;
  fullName: string;
  roleName: string;
  employeeId: number | null;
}

export interface EmployeeInput {
  fullName: string;
  phone: string;
  email: string;
  position: Position;
  specialty: string;
  startDate: string;
  endDate: string;
  note: string;
  userId: number | null;
}

export interface CertificateInput {
  certType: CertificateType;
  name: string;
  certificateNo: string;
  issuer: string;
  issuedDate: string;
  expiryDate: string;
  note: string;
}

export const POSITION_LABELS: Record<Position, string> = {
  farm_manager: "Quản lý trại",
  farm_technician: "KTV nhà nấm",
  warehouse_keeper: "Thủ kho",
  sales: "Bán hàng / CSKH",
  accountant_qc: "Kế toán / QC",
  worker: "Công nhân",
  intern: "Sinh viên thực tập",
  other: "Khác",
};

export const CERTIFICATE_LABELS: Record<CertificateType, string> = {
  food_safety: "An toàn vệ sinh thực phẩm",
  gacp_who: "GACP-WHO",
  other: "Chứng chỉ khác",
};

export const STATUS_LABELS: Record<CertificateStatus, string> = {
  valid: "Còn hạn",
  expiring: "Sắp hết hạn",
  expired: "Hết hạn",
};
