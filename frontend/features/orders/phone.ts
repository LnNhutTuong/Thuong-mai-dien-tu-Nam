// Cùng quy tắc với backend (app/core/phone.py).
// Di động: 10 số, đầu 03/05/07/08/09. Cố định: 11 số, đầu 02. Chấp nhận +84.
export function normalizeVnPhone(value: string): string | null {
  const phone = value
    .replace(/[\s.\-()]+/g, "")
    .replace(/^(\+84|84(?=\d{9,10}$))/, "0");
  return /^0(?:[35789]\d{8}|2\d{9})$/.test(phone) ? phone : null;
}
