import { apiRequest } from "@/shared/http";
import type {
  BatchClimate,
  BatchClimateDto,
  ClimateValues,
  StageTarget,
  StageTargetDto,
} from "./climateTypes";

function toTarget(d: StageTargetDto): StageTarget {
  return { stage: d.stage, stageLabel: d.stage_label, values: d.values, isDefault: d.is_default };
}

function toBatchClimate(d: BatchClimateDto): BatchClimate {
  return {
    stageLabel: d.stage_label,
    target: d.target,
    live: d.live,
    syncs: d.syncs.map((s) => ({
      id: s.id,
      stageLabel: s.stage_label,
      values: s.values,
      status: s.status,
      error: s.error,
      createdByName: s.created_by_name,
      createdAt: s.created_at,
    })),
  };
}

export async function listStageTargets(): Promise<StageTarget[]> {
  return (await apiRequest<StageTargetDto[]>("GET", "/climate/targets")).map(toTarget);
}

export async function saveStageTarget(stage: string, values: ClimateValues): Promise<StageTarget> {
  return toTarget(await apiRequest<StageTargetDto>("PUT", `/climate/targets/${stage}`, values));
}

export async function getBatchClimate(batchId: number): Promise<BatchClimate> {
  return toBatchClimate(await apiRequest<BatchClimateDto>("GET", `/climate/batches/${batchId}`));
}

export async function resendBatchClimate(batchId: number): Promise<BatchClimate> {
  return toBatchClimate(await apiRequest<BatchClimateDto>("POST", `/climate/batches/${batchId}/resend`));
}
