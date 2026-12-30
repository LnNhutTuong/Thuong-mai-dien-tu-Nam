"use client";

import { FileSearch, Send } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { DataTable, type Column } from "@/shared/ui/DataTable";
import { formatNumber } from "../format";
import { useTraceBatches } from "../hooks/useTraceBatches";
import type { TraceBatch } from "../types";
import { ProfileModal } from "./ProfileModal";
import { NbcCell, SendStatus } from "./TraceStatus";

type Tab = "todo" | "sent" | "unfinished";

const TABS: readonly { id: Tab; label: string; empty: string }[] = [
  { id: "todo", label: "Cần gửi", empty: "Không có lô nào chờ gửi." },
  { id: "sent", label: "Đã gửi", empty: "Chưa gửi lô nào." },
  { id: "unfinished", label: "Chưa chốt", empty: "Mọi lô đều đã chốt sản lượng." },
];

function tabOf(batch: TraceBatch): Tab {
  if (batch.state === "sent") return "sent";
  return batch.blocker ? "unfinished" : "todo";
}

export function TraceView() {
  const { list, error, busyId, send, simulate } = useTraceBatches();
  const [tab, setTab] = useState<Tab>("todo");
  const [viewing, setViewing] = useState<TraceBatch | null>(null);
  const items = list?.items ?? [];

  const columns: Column<TraceBatch>[] = [
    {
      key: "batch",
      header: "Lô sản xuất",
      render: (b) => (
        <>
          <p className="font-medium text-slate-900">{b.batchCode}</p>
          <p className="text-xs text-slate-500">{b.formulaName}</p>
        </>
      ),
    },
    {
      key: "yield",
      header: "Sản lượng khô",
      render: (b) => (
        <>
          <p className="tabular-nums">{b.dryYieldKg ? `${formatNumber(b.dryYieldKg)} kg` : "—"}</p>
          <p className="text-xs text-slate-500">
            {b.finishedLotCount > 0 ? `${b.finishedLotCount} lô thành phẩm` : "Chưa nhập kho thành phẩm"}
          </p>
        </>
      ),
    },
    { key: "send", header: "Gửi Dự án 3", render: (b) => <SendStatus batch={b} configured={list?.configured ?? false} /> },
    {
      key: "nbc",
      header: "Cổng NBC-Trace",
      render: (b) => (
        <NbcCell
          batch={b}
          canSimulate={list?.canSimulate ?? false}
          busy={busyId === b.batchId}
          onSimulate={(status) => simulate(b.batchId, status)}
        />
      ),
    },
  ];

  const rowActions = (b: TraceBatch) => (
    <>
      <Button size="sm" variant="neutral" onClick={() => setViewing(b)}>
        <FileSearch className="h-3.5 w-3.5" />
        Xem hồ sơ
      </Button>
      {list?.canSend && !b.blocker && (
        <Button size="sm" variant={b.state === "sent" ? "tonal" : "primary"} disabled={busyId !== null} onClick={() => send(b.batchId)}>
          <Send className="h-3.5 w-3.5" />
          {busyId === b.batchId ? "Đang gửi..." : b.sentAt ? "Gửi lại" : "Gửi"}
        </Button>
      )}
    </>
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Cầu nối truy xuất nguồn gốc</h1>
        <p className="mt-1 text-sm text-slate-500">Gửi hồ sơ lô đã chốt sản lượng sang Dự án 3 để in tem QR</p>
      </div>

      {error && <Alert message={error} />}
      {list && !list.configured && (
        <Alert kind="info" message="Chưa nối Dự án 3 nên đang giả lập: bấm gửi không chuyển dữ liệu đi đâu." />
      )}

      <div className="flex flex-wrap gap-2">
        {TABS.map(({ id, label }) => (
          <Button key={id} variant={tab === id ? "primary" : "secondary"} aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
            {list && <span className="tabular-nums">({items.filter((b) => tabOf(b) === id).length})</span>}
          </Button>
        ))}
      </div>

      <DataTable
        columns={columns}
        rows={items.filter((b) => tabOf(b) === tab)}
        rowKey={(b) => b.batchId}
        loading={!list && !error}
        emptyText={list && items.length === 0
          ? "Chưa có lô sản xuất nào. Tạo lô ở mục Lô sản xuất / Công thức phôi trước."
          : TABS.find((t) => t.id === tab)?.empty}
        actions={rowActions}
      />

      {viewing && (
        <ProfileModal batchId={viewing.batchId} batchCode={viewing.batchCode} onClose={() => setViewing(null)} />
      )}
    </div>
  );
}
