"use client";

import { Camera, ImageUp } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/shared/ui/Button";
import { readQrFromPhoto } from "../qr";

export interface QrPhotoButtonProps {
  onRead: (code: string) => Promise<void>;
  onFail: (message: string) => void;
  /** true: chỉ chọn ảnh có sẵn, không đòi mở camera */
  pickOnly?: boolean;
}

/** Đọc mã QR từ một ảnh. Trên điện thoại mở thẳng camera để chụp, nên chạy được cả khi web không có HTTPS. */
export function QrPhotoButton({ onRead, onFail, pickOnly = false }: QrPhotoButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // chọn lại đúng ảnh đó vẫn chạy
    if (!file) return;
    setReading(true);
    try {
      let code: string | null;
      try {
        code = await readQrFromPhoto(file);
      } catch {
        onFail("Không mở được ảnh. Hãy chụp lại.");
        return;
      }
      if (code) await onRead(code);
      else onFail("Không thấy mã QR trong ảnh. Chụp gần hơn, đủ sáng và giữ chắc tay.");
    } finally {
      setReading(false);
    }
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture={pickOnly ? undefined : "environment"}
        aria-label="Ảnh mã QR"
        tabIndex={-1}
        className="sr-only"
        onChange={(e) => void handleFile(e)}
      />
      <Button
        variant={pickOnly ? "ghost" : "tonal"}
        disabled={reading}
        className={pickOnly ? undefined : "w-full sm:w-auto"}
        onClick={() => input.current?.click()}
      >
        {pickOnly ? <ImageUp className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
        {reading ? "Đang đọc mã..." : pickOnly ? "Chọn ảnh mã QR" : "Quét QR bằng camera"}
      </Button>
    </>
  );
}
