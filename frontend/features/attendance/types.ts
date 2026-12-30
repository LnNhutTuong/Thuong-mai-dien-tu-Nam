export type ShiftCode = "morning" | "afternoon" | "night";
export type PunchMethod = "gps" | "wifi" | "manual";

// --- DTO: đúng hình dạng JSON backend trả về (snake_case) ---
export interface EmployeeBriefDto {
  id: number;
  code: string;
  full_name: string;
}

export interface AssignmentDto {
  id: number;
  employee_id: number;
  employee_code: string;
  employee_name: string;
  work_date: string;
  shift_code: ShiftCode;
  start_at: string;
  end_at: string;
  note: string | null;
  attended: boolean;
}

export interface AttendanceRecordDto {
  id: number;
  employee_id: number;
  employee_code: string;
  employee_name: string;
  work_date: string;
  shift_code: ShiftCode | null;
  check_in_at: string;
  check_out_at: string | null;
  check_in_method: PunchMethod;
  check_in_distance_m: number | null;
  check_out_method: PunchMethod | null;
  check_out_distance_m: number | null;
  late_minutes: number | null;
  early_minutes: number | null;
  missing_checkout: boolean;
  note: string | null;
  adjusted: boolean;
}

export interface SettingsDto {
  qr_token: string;
  public_url: string | null;
  latitude: number | null;
  longitude: number | null;
  radius_m: number;
  wifi_networks: string;
  shift_times: Record<ShiftCode, { start: string; end: string }>;
  your_ip: string | null;
}

export interface MyAttendanceDto {
  employee: EmployeeBriefDto | null;
  can_manage: boolean;
  open_record: AttendanceRecordDto | null;
  upcoming: AssignmentDto[];
  recent: AttendanceRecordDto[];
}

// --- Type dùng trong UI (camelCase) ---
export interface EmployeeBrief {
  id: number;
  code: string;
  fullName: string;
}

export interface Assignment {
  id: number;
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  workDate: string;
  shiftCode: ShiftCode;
  startAt: string;
  endAt: string;
  note: string | null;
  attended: boolean;
}

export interface AttendanceRecord {
  id: number;
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  workDate: string;
  shiftCode: ShiftCode | null;
  checkInAt: string;
  checkOutAt: string | null;
  checkInMethod: PunchMethod;
  checkInDistanceM: number | null;
  checkOutMethod: PunchMethod | null;
  checkOutDistanceM: number | null;
  lateMinutes: number | null;
  earlyMinutes: number | null;
  missingCheckout: boolean;
  note: string | null;
  adjusted: boolean;
}

export interface CheckInSettings {
  qrToken: string;
  publicUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  radiusM: number;
  wifiNetworks: string;
  shiftTimes: Record<ShiftCode, { start: string; end: string }>;
  yourIp: string | null;
}

export interface SettingsInput {
  publicUrl: string;
  latitude: string;
  longitude: string;
  radiusM: string;
  wifiNetworks: string;
  shiftTimes: Record<ShiftCode, { start: string; end: string }>;
}

export interface MyAttendance {
  employee: EmployeeBrief | null;
  canManage: boolean;
  openRecord: AttendanceRecord | null;
  upcoming: Assignment[];
  recent: AttendanceRecord[];
}

export interface AssignInput {
  employeeId: number;
  shiftCode: ShiftCode;
  dateFrom: string;
  dateTo: string;
}

export interface RecordInput {
  employeeId: number;
  checkInAt: string; // giá trị ô datetime-local, giờ Việt Nam
  checkOutAt: string;
  note: string;
}

export interface Position {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export type ActionResult = { ok: true } | { ok: false; error: string };

export const SHIFT_CODES: readonly ShiftCode[] = ["morning", "afternoon", "night"];

export const SHIFT_LABELS: Record<ShiftCode, string> = {
  morning: "Ca sáng",
  afternoon: "Ca chiều",
  night: "Ca đêm",
};

export const METHOD_LABELS: Record<PunchMethod, string> = {
  gps: "GPS",
  wifi: "Wi-Fi trại",
  manual: "Quản lý nhập",
};
