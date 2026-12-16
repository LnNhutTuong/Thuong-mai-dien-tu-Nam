import { toast } from "sonner";

export function formatToastTimestamp(date = new Date()): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day}/${month}/${year} - ${hours}h${minutes}p`;
}

export const notify = {
  success(message: string, detail?: string) {
    const timestamp = formatToastTimestamp();
    toast.success(message, {
      description: detail ? `${detail} • ${timestamp}` : timestamp,
    });
  },
  error(message: string, detail?: string) {
    const timestamp = formatToastTimestamp();
    toast.error(message, {
      description: detail ? `${detail} • ${timestamp}` : timestamp,
    });
  },
};
