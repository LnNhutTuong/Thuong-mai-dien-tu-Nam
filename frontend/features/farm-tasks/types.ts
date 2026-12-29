export type AlertType =
  | "co2_high"
  | "ro_water_low"
  | "mold_detected"
  | "temperature_abnormal"
  | "humidity_abnormal"
  | "pressure_low"
  | "other";
export type TaskSource = "thingsboard" | "camera_ai" | "simulated";
export type Severity = "urgent" | "normal";
export type TaskStatus = "open" | "in_progress" | "done" | "cancelled";
export type TaskState = "active" | "closed";
export type Position =
  | "farm_manager"
  | "farm_technician"
  | "warehouse_keeper"
  | "sales"
  | "accountant_qc"
  | "worker"
  | "intern"
  | "other";

// --- DTO: đúng hình dạng JSON backend trả về (snake_case) ---
export interface FarmTaskDto {
  id: number;
  code: string;
  source: TaskSource;
  alert_type: AlertType;
  severity: Severity;
  location: string;
  value: number | null;
  unit: string | null;
  message: string | null;
  status: TaskStatus;
  assignee_id: number | null;
  assignee_name: string | null;
  due_at: string;
  closed_at: string | null;
  result_note: string | null;
  occurrences: number;
}

export interface TaskListDto {
  can_manage: boolean;
  can_simulate: boolean;
  can_claim: boolean;
  my_employee_id: number | null;
  items: FarmTaskDto[];
}

export interface AssigneeDto {
  id: number;
  name: string;
  position: Position;
  on_duty: boolean;
}

export interface AlertResultDto {
  code: string;
  created: boolean;
  assignee_name: string | null;
}

// --- Dùng trong giao diện ---
export interface FarmTask {
  id: number;
  code: string;
  source: TaskSource;
  alertType: AlertType;
  severity: Severity;
  location: string;
  value: number | null;
  unit: string | null;
  message: string | null;
  status: TaskStatus;
  assigneeId: number | null;
  assigneeName: string | null;
  dueAt: string;
  closedAt: string | null;
  resultNote: string | null;
  occurrences: number;
}

export interface TaskList {
  canManage: boolean;
  canSimulate: boolean;
  canClaim: boolean;
  myEmployeeId: number | null;
  items: FarmTask[];
}

export interface Assignee {
  id: number;
  name: string;
  position: Position;
  onDuty: boolean;
}

export interface SimulateInput {
  alertType: AlertType;
  location: string;
  value: number | null;
  unit: string | null;
  severity: Severity | null;
}

export interface AlertResult {
  code: string;
  created: boolean;
  assigneeName: string | null;
}

export type ActionResult = { ok: true } | { ok: false; error: string };

export const ALERT_LABELS: Record<AlertType, string> = {
  co2_high: "CO₂ cao",
  ro_water_low: "Nước RO sắp cạn",
  mold_detected: "Phát hiện mốc",
  temperature_abnormal: "Nhiệt độ bất thường",
  humidity_abnormal: "Độ ẩm bất thường",
  pressure_low: "Áp suất phòng sạch thấp",
  other: "Cảnh báo khác",
};

export const SOURCE_LABELS: Record<TaskSource, string> = {
  thingsboard: "ThingsBoard",
  camera_ai: "Camera AI",
  simulated: "Giả lập",
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  open: "Chờ nhận",
  in_progress: "Đang làm",
  done: "Đã xong",
  cancelled: "Đã hủy",
};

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
