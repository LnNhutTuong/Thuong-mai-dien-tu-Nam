import { apiRequest } from "@/shared/http";
import type {
  AssignInput,
  Assignment,
  AssignmentDto,
  AttendanceRecord,
  AttendanceRecordDto,
  CheckInSettings,
  EmployeeBrief,
  EmployeeBriefDto,
  MyAttendance,
  MyAttendanceDto,
  Position,
  RecordInput,
  SettingsDto,
  SettingsInput,
} from "./types";
import { fromInput } from "./time";

const toEmployee = (d: EmployeeBriefDto): EmployeeBrief => ({ id: d.id, code: d.code, fullName: d.full_name });

const toAssignment = (d: AssignmentDto): Assignment => ({
  id: d.id,
  employeeId: d.employee_id,
  employeeCode: d.employee_code,
  employeeName: d.employee_name,
  workDate: d.work_date,
  shiftCode: d.shift_code,
  startAt: d.start_at,
  endAt: d.end_at,
  note: d.note,
  attended: d.attended,
});

const toRecord = (d: AttendanceRecordDto): AttendanceRecord => ({
  id: d.id,
  employeeId: d.employee_id,
  employeeCode: d.employee_code,
  employeeName: d.employee_name,
  workDate: d.work_date,
  shiftCode: d.shift_code,
  checkInAt: d.check_in_at,
  checkOutAt: d.check_out_at,
  checkInMethod: d.check_in_method,
  checkInDistanceM: d.check_in_distance_m,
  checkOutMethod: d.check_out_method,
  checkOutDistanceM: d.check_out_distance_m,
  lateMinutes: d.late_minutes,
  earlyMinutes: d.early_minutes,
  missingCheckout: d.missing_checkout,
  note: d.note,
  adjusted: d.adjusted,
});

const toSettings = (d: SettingsDto): CheckInSettings => ({
  qrToken: d.qr_token,
  publicUrl: d.public_url,
  latitude: d.latitude,
  longitude: d.longitude,
  radiusM: d.radius_m,
  wifiNetworks: d.wifi_networks,
  shiftTimes: d.shift_times,
  yourIp: d.your_ip,
});

export async function getMyAttendance(): Promise<MyAttendance> {
  const d = await apiRequest<MyAttendanceDto>("GET", "/attendance/me");
  return {
    employee: d.employee && toEmployee(d.employee),
    canManage: d.can_manage,
    openRecord: d.open_record && toRecord(d.open_record),
    upcoming: d.upcoming.map(toAssignment),
    recent: d.recent.map(toRecord),
  };
}

export async function punch(
  action: "check-in" | "check-out",
  token: string,
  position: Position | null,
): Promise<AttendanceRecord> {
  const body = { token, ...position };
  return toRecord(await apiRequest<AttendanceRecordDto>("POST", `/attendance/me/${action}`, body));
}

export async function getSchedule(from: string, to: string): Promise<Assignment[]> {
  const path = `/attendance/schedule?date_from=${from}&date_to=${to}`;
  return (await apiRequest<AssignmentDto[]>("GET", path)).map(toAssignment);
}

export async function getRecords(from: string, to: string): Promise<AttendanceRecord[]> {
  const path = `/attendance/records?date_from=${from}&date_to=${to}`;
  return (await apiRequest<AttendanceRecordDto[]>("GET", path)).map(toRecord);
}

export async function getActiveEmployees(): Promise<EmployeeBrief[]> {
  return (await apiRequest<EmployeeBriefDto[]>("GET", "/attendance/employees")).map(toEmployee);
}

export async function assignShift(input: AssignInput): Promise<{ created: number; skipped: number }> {
  return apiRequest("POST", "/attendance/assignments", {
    employee_id: input.employeeId,
    shift_code: input.shiftCode,
    date_from: input.dateFrom,
    date_to: input.dateTo || null,
  });
}

export async function unassignShift(id: number): Promise<void> {
  await apiRequest<void>("DELETE", `/attendance/assignments/${id}`);
}

export async function saveRecord(id: number | null, input: RecordInput): Promise<void> {
  const times = {
    check_in_at: fromInput(input.checkInAt),
    check_out_at: input.checkOutAt ? fromInput(input.checkOutAt) : null,
    note: input.note,
  };
  if (id === null) await apiRequest("POST", "/attendance/records", { employee_id: input.employeeId, ...times });
  else await apiRequest("PUT", `/attendance/records/${id}`, times);
}

export async function getSettings(): Promise<CheckInSettings> {
  return toSettings(await apiRequest<SettingsDto>("GET", "/attendance/settings"));
}

export async function updateSettings(input: SettingsInput): Promise<CheckInSettings> {
  const body = {
    public_url: input.publicUrl || null,
    latitude: input.latitude.trim() ? Number(input.latitude) : null,
    longitude: input.longitude.trim() ? Number(input.longitude) : null,
    radius_m: Number(input.radiusM),
    wifi_networks: input.wifiNetworks,
    shift_times: input.shiftTimes,
  };
  return toSettings(await apiRequest<SettingsDto>("PUT", "/attendance/settings", body));
}

export async function rotateQr(): Promise<CheckInSettings> {
  return toSettings(await apiRequest<SettingsDto>("POST", "/attendance/settings/rotate-qr"));
}

/** Hỏi vị trí điện thoại. null = không lấy được (bị từ chối, trang http...), máy chủ sẽ thử theo Wi-Fi. */
export function currentPosition(): Promise<Position | null> {
  if (!navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  });
}
