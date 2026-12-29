import { apiRequest } from "@/shared/http";
import type {
  NbcStatus,
  TraceBatch,
  TraceBatchDto,
  TraceList,
  TraceListDto,
  TraceProfile,
  TraceProfileDto,
} from "./types";

const toBatch = (d: TraceBatchDto): TraceBatch => ({
  batchId: d.batch_id,
  batchCode: d.batch_code,
  formulaName: d.formula_name,
  dryYieldKg: d.dry_yield_kg,
  finishedLotCount: d.finished_lot_count,
  blocker: d.blocker,
  state: d.state,
  simulated: d.simulated,
  sentAt: d.sent_at,
  sentByName: d.sent_by_name,
  error: d.error,
  nbcStatus: d.nbc_status,
  nbcReceiptId: d.nbc_receipt_id,
  nbcMessage: d.nbc_message,
  nbcUpdatedAt: d.nbc_updated_at,
});

export async function getTraceBatches(): Promise<TraceList> {
  const d = await apiRequest<TraceListDto>("GET", "/erp/trace/batches");
  return {
    configured: d.configured,
    canSend: d.can_send,
    canSimulate: d.can_simulate,
    items: d.items.map(toBatch),
  };
}

export async function getTraceProfile(batchId: number): Promise<TraceProfile> {
  const d = await apiRequest<TraceProfileDto>("GET", `/erp/trace/batches/${batchId}/profile`);
  return { batchCode: d.batch_code, blocker: d.blocker, data: d.profile };
}

export async function sendTraceBatch(batchId: number): Promise<TraceBatch> {
  return toBatch(await apiRequest<TraceBatchDto>("POST", `/erp/trace/batches/${batchId}/send`));
}

export async function simulateNbcStatus(batchId: number, status: NbcStatus): Promise<TraceBatch> {
  return toBatch(
    await apiRequest<TraceBatchDto>("POST", `/erp/trace/batches/${batchId}/simulate-nbc`, { status }),
  );
}
