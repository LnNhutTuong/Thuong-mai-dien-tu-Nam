import { Badge } from "@/shared/ui/Badge";
import { minutesText } from "../time";
import type { AttendanceRecord } from "../types";

const WARN = "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/25";
const BAD = "bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/25";

export function RecordBadges({ record }: { record: AttendanceRecord }) {
  return (
    <div className="flex flex-wrap gap-1">
      {record.missingCheckout && <Badge className={BAD}>Thiếu giờ ra</Badge>}
      {!record.checkOutAt && !record.missingCheckout && <Badge variant="success">Đang trong ca</Badge>}
      {!!record.lateMinutes && <Badge className={WARN}>Trễ {minutesText(record.lateMinutes)}</Badge>}
      {!!record.earlyMinutes && <Badge className={WARN}>Về sớm {minutesText(record.earlyMinutes)}</Badge>}
      {!record.shiftCode && <Badge variant="muted">Ngoài lịch</Badge>}
      {record.adjusted && <Badge variant="muted">Đã chỉnh tay</Badge>}
    </div>
  );
}
