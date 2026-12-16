import type { InputHTMLAttributes } from "react";

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

export function TextField({ label, className = "", ...rest }: TextFieldProps) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-gray-700">{label}</span>
      <input className={`w-full rounded border border-gray-300 p-2 ${className}`} {...rest} />
    </label>
  );
}
