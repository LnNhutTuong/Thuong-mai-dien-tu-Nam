"use client";

import { Camera, CameraOff } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/Button";
import { useQrCamera } from "../hooks/useQrCamera";
import { QrPhotoButton, type QrPhotoButtonProps } from "./QrPhotoButton";

/**
 * live: xem trực tiếp qua camera (localhost hoặc HTTPS).
 * photo: điện thoại mở web bằng HTTP, chỉ chụp được từng ảnh.
 * pick: máy tính không dùng được camera qua địa chỉ đang mở, chỉ chọn ảnh có sẵn.
 */
type Mode = "live" | "photo" | "pick";

export function QrScanner({ onRead, onFail }: Pick<QrPhotoButtonProps, "onRead" | "onFail">) {
  // chỉ biết được ở trình duyệt, nên chờ sau lần vẽ đầu
  const [mode, setMode] = useState<Mode | null>(null);
  const camera = useQrCamera(onRead, onFail);

  useEffect(() => {
    if (window.isSecureContext && "mediaDevices" in navigator) setMode("live");
    else setMode(window.matchMedia("(pointer: coarse)").matches ? "photo" : "pick");
  }, []);

  if (!mode) return null;
  if (mode === "photo") return <QrPhotoButton onRead={onRead} onFail={onFail} />;
  if (mode === "pick")
    return (
      <div className="space-y-1">
        <QrPhotoButton onRead={onRead} onFail={onFail} pickOnly />
        <p className="text-xs text-slate-500">
          Muốn bật camera, hãy mở web bằng địa chỉ localhost hoặc HTTPS.
        </p>
      </div>
    );

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {camera.active ? (
          <Button variant="neutral" onClick={camera.stop}>
            <CameraOff className="h-4 w-4" />
            Tắt camera
          </Button>
        ) : (
          <Button variant="tonal" onClick={camera.start}>
            <Camera className="h-4 w-4" />
            Quét QR bằng camera
          </Button>
        )}
        <QrPhotoButton onRead={onRead} onFail={onFail} pickOnly />
      </div>
      {camera.active && (
        <figure className="max-w-sm">
          <video
            ref={camera.videoRef}
            muted
            playsInline
            aria-label="Hình từ camera"
            className="aspect-video w-full rounded-lg bg-slate-900 object-contain"
          />
          <figcaption className="mt-1 text-xs text-slate-600">
            Đưa tem vào giữa khung, cách camera khoảng một gang tay. Đọc được là tự ghi nhận.
          </figcaption>
        </figure>
      )}
    </div>
  );
}
