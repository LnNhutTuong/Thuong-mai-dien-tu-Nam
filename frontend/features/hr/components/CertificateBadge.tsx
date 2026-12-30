import { Badge } from "@/shared/ui/Badge";
import type { CertificateStatus } from "../types";

const STYLES: Record<CertificateStatus, string> = {
  valid: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20",
  expiring: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/30",
  expired: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/30",
};

export function CertificateBadge({ status, label }: { status: CertificateStatus; label: string }) {
  return <Badge className={STYLES[status]}>{label}</Badge>;
}
