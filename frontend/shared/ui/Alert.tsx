import { AlertCircle, Info } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AlertProps {
  kind?: "error" | "info";
  message: string;
}

export function Alert({ kind = "error", message }: AlertProps) {
  const isError = kind === "error";
  const Icon = isError ? AlertCircle : Info;
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm",
        isError ? "border-red-200 bg-red-50/80 text-red-700" : "border-slate-200 bg-slate-50 text-slate-700",
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
