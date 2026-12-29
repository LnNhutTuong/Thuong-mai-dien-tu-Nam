/** yyyy-mm-dd → dd/mm/yyyy; không có ngày thì gạch ngang. */
export function formatViDate(isoDate: string | null): string {
  if (!isoDate) return "—";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}
