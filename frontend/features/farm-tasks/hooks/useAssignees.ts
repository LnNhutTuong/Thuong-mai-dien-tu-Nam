"use client";

import { useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { getAssignees } from "../service";
import type { Assignee } from "../types";

export function useAssignees() {
  const [people, setPeople] = useState<Assignee[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getAssignees()
      .then((rows) => alive && setPeople(rows))
      .catch((e) => {
        if (!alive) return;
        const message = errorMessage(e);
        setError(message);
        notify.error("Không tải được danh sách nhân viên", message);
      });
    return () => {
      alive = false;
    };
  }, []);

  return { people, error };
}
