export interface AlertProps {
  kind?: "error" | "info";
  message: string;
}

export function Alert({ kind = "error", message }: AlertProps) {
  const style = kind === "error" ? "border-red-200 bg-red-50 text-red-700" : "border-blue-200 bg-blue-50 text-blue-700";
  return <p className={`rounded border px-3 py-2 text-sm ${style}`}>{message}</p>;
}
