"use client";

import { useEffect, useRef, useState } from "react";

const EVERY_MS = 200;
const MAX_SIDE = 960;
// mã vừa đọc phải rời khung hình bấy lâu mới gửi lại, để một tem không bị gửi liên tục
const RESEND_AFTER_MS = 2000;

function cameraError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError")
    return "Trình duyệt chưa được phép dùng camera. Bấm biểu tượng cạnh địa chỉ web, cho phép Camera rồi bấm lại.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "Máy này không có camera. Chọn ảnh mã QR hoặc gõ mã.";
  if (name === "NotReadableError") return "Camera đang được ứng dụng khác dùng. Tắt ứng dụng đó rồi bấm lại.";
  return "Không mở được camera. Chọn ảnh mã QR hoặc gõ mã.";
}

/** Bật camera và đọc mã QR liên tục vào `videoRef`. Camera tắt khi gọi stop hoặc khi component bị gỡ. */
export function useQrCamera(onRead: (code: string) => Promise<void>, onFail: (message: string) => void) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(false);
  const handlers = useRef({ onRead, onFail });
  useEffect(() => {
    handlers.current = { onRead, onFail };
  });

  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const release = () => stream?.getTracks().forEach((track) => track.stop());

    async function run() {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
      });
      const video = videoRef.current;
      // người dùng tắt trong lúc đang chờ cấp quyền
      if (stopped || !video) return release();
      video.srcObject = stream;
      await video.play();
      const { default: jsQR } = await import("jsqr");
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Trình duyệt không xử lý được ảnh");
      let last = "";
      let seenAt = 0;

      const tick = async () => {
        if (stopped || !video.videoWidth) {
          if (!stopped) timer = setTimeout(() => void tick(), EVERY_MS);
          return;
        }
        const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const image = context.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(image.data, image.width, image.height)?.data.trim();
        if (code) {
          const repeated = code === last && Date.now() - seenAt < RESEND_AFTER_MS;
          last = code;
          seenAt = Date.now();
          if (!repeated) {
            await handlers.current.onRead(code);
            seenAt = Date.now();
          }
        }
        if (!stopped) timer = setTimeout(() => void tick(), EVERY_MS);
      };
      await tick();
    }

    run().catch((error) => {
      release();
      if (stopped) return;
      handlers.current.onFail(cameraError(error));
      setActive(false);
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      release();
    };
  }, [active]);

  return { videoRef, active, start: () => setActive(true), stop: () => setActive(false) };
}
