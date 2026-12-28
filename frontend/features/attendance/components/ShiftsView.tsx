"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { useMyAttendance } from "../hooks/useMyAttendance";
import { RecordsPanel } from "./RecordsPanel";
import { ScheduleGrid } from "./ScheduleGrid";
import { SettingsPanel } from "./SettingsPanel";

type Tab = "schedule" | "records" | "settings";

export function ShiftsView() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("schedule");
  const { me, error } = useMyAttendance();
  const canManage = me?.canManage ?? false;
  const tabs: { id: Tab; label: string }[] = [
    { id: "schedule", label: "Lịch ca" },
    { id: "records", label: "Bảng công" },
    ...(canManage ? [{ id: "settings" as const, label: "Mã QR & cấu hình" }] : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Ca trực & chấm công</h1>
          <p className="mt-1 text-sm text-slate-500">Lịch ca sáng, chiều, đêm và giờ vào ra của nhân viên</p>
        </div>
        <Button variant="secondary" onClick={() => router.push("/check-in")}>
          Chấm công của tôi
        </Button>
      </div>

      {error && <Alert message={error} />}

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Button key={t.id} variant={tab === t.id ? "primary" : "secondary"} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </Button>
        ))}
      </div>

      {me && tab === "schedule" && <ScheduleGrid canManage={canManage} />}
      {me && tab === "records" && <RecordsPanel canManage={canManage} />}
      {me && tab === "settings" && canManage && <SettingsPanel />}
    </div>
  );
}
