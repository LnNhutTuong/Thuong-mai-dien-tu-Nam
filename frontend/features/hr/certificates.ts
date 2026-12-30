// Hàm thuần về chứng chỉ, dùng cho bảng danh sách và thẻ thống kê.
import { CERTIFICATE_LABELS, type Certificate, type CertificateStatus } from "./types";

const RANK: Record<CertificateStatus, number> = { valid: 2, expiring: 1, expired: 0 };

export function certificateTitle(certificate: Certificate): string {
  return certificate.certType === "other"
    ? (certificate.name ?? CERTIFICATE_LABELS.other)
    : CERTIFICATE_LABELS[certificate.certType];
}

/** Mỗi loại chỉ lấy tờ còn hạn lâu nhất: đã tập huấn lại thì tờ cũ hết hạn không còn đáng báo. */
export function currentCertificates(certificates: readonly Certificate[]): Certificate[] {
  const best = new Map<string, Certificate>();
  for (const certificate of certificates) {
    const key = certificateTitle(certificate).toLocaleLowerCase("vi");
    const kept = best.get(key);
    if (!kept || RANK[certificate.status] > RANK[kept.status]) best.set(key, certificate);
  }
  return [...best.values()];
}

export function needsRenewal(certificates: readonly Certificate[]): boolean {
  return currentCertificates(certificates).some((c) => c.status !== "valid");
}

export function formatDate(value: string | null): string {
  return value ? value.split("-").reverse().join("/") : "—";
}
