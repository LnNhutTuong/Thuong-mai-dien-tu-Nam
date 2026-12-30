import type { BatchStatus } from "./types";

/** Trống (null) nghĩa là chặng đó không điều khiển chỉ số này */
export interface ClimateValues {
  temp_min: number | null;
  temp_max: number | null;
  humidity_min: number | null;
  humidity_max: number | null;
  co2_max: number | null;
  pressure_min: number | null;
  pressure_max: number | null;
}

export interface StageTargetDto {
  stage: BatchStatus;
  stage_label: string;
  values: ClimateValues;
  is_default: boolean;
}

export interface StageTarget {
  stage: BatchStatus;
  stageLabel: string;
  values: ClimateValues;
  isDefault: boolean;
}

export type ClimateSyncStatus = "simulated" | "sent" | "failed";

export interface ClimateSyncDto {
  id: number;
  stage: BatchStatus;
  stage_label: string;
  values: ClimateValues;
  status: ClimateSyncStatus;
  error: string | null;
  created_by_name: string;
  created_at: string;
}

export interface ClimateSync {
  id: number;
  stageLabel: string;
  values: ClimateValues;
  status: ClimateSyncStatus;
  error: string | null;
  createdByName: string;
  createdAt: string;
}

export interface BatchClimateDto {
  stage: BatchStatus;
  stage_label: string;
  target: ClimateValues | null;
  live: boolean;
  syncs: ClimateSyncDto[];
}

export interface BatchClimate {
  stageLabel: string;
  target: ClimateValues | null;
  live: boolean;
  syncs: ClimateSync[];
}
