import { apiRequest } from "@/shared/http";
import type {
  AlertResult,
  AlertResultDto,
  Assignee,
  AssigneeDto,
  FarmTask,
  FarmTaskDto,
  SimulateInput,
  TaskList,
  TaskListDto,
  TaskState,
} from "./types";

const toTask = (d: FarmTaskDto): FarmTask => ({
  id: d.id,
  code: d.code,
  source: d.source,
  alertType: d.alert_type,
  severity: d.severity,
  location: d.location,
  value: d.value,
  unit: d.unit,
  message: d.message,
  status: d.status,
  assigneeId: d.assignee_id,
  assigneeName: d.assignee_name,
  dueAt: d.due_at,
  closedAt: d.closed_at,
  resultNote: d.result_note,
  occurrences: d.occurrences,
});

export async function getTasks(state: TaskState): Promise<TaskList> {
  const d = await apiRequest<TaskListDto>("GET", `/farm-tasks?state=${state}`);
  return {
    canManage: d.can_manage,
    canSimulate: d.can_simulate,
    canClaim: d.can_claim,
    myEmployeeId: d.my_employee_id,
    items: d.items.map(toTask),
  };
}

export async function getAssignees(): Promise<Assignee[]> {
  const rows = await apiRequest<AssigneeDto[]>("GET", "/farm-tasks/assignees");
  return rows.map((d) => ({ id: d.id, name: d.name, position: d.position, onDuty: d.on_duty }));
}

export async function startTask(id: number): Promise<void> {
  await apiRequest("POST", `/farm-tasks/${id}/start`);
}

export async function completeTask(id: number, note: string): Promise<void> {
  await apiRequest("POST", `/farm-tasks/${id}/complete`, { note });
}

export async function cancelTask(id: number, note: string): Promise<void> {
  await apiRequest("POST", `/farm-tasks/${id}/cancel`, { note });
}

export async function assignTask(id: number, employeeId: number): Promise<void> {
  await apiRequest("POST", `/farm-tasks/${id}/assign`, { employee_id: employeeId });
}

export async function simulateAlert(input: SimulateInput): Promise<AlertResult> {
  const d = await apiRequest<AlertResultDto>("POST", "/farm-tasks/simulate", {
    alert_type: input.alertType,
    location: input.location,
    value: input.value,
    unit: input.unit,
    severity: input.severity,
  });
  return { code: d.code, created: d.created, assigneeName: d.assignee_name };
}
