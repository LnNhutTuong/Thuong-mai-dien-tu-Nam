"use client";

import { useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { listStageTargets, saveStageTarget } from "../climateService";
import type { ClimateValues, StageTarget } from "../climateTypes";

export function useStageTargets() {
  const [targets, setTargets] = useState<StageTarget[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingStage, setSavingStage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    listStageTargets()
      .then((data) => alive && setTargets(data))
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, []);

  async function save(stage: string, values: ClimateValues) {
    setSavingStage(stage);
    try {
      const saved = await saveStageTarget(stage, values);
      setTargets((prev) => prev?.map((t) => (t.stage === saved.stage ? saved : t)) ?? prev);
      notify.success(`Đã lưu ngưỡng chặng ${saved.stageLabel}`);
    } catch (e) {
      notify.error("Không lưu được ngưỡng", errorMessage(e));
    } finally {
      setSavingStage(null);
    }
  }

  return { targets, error, savingStage, save };
}
