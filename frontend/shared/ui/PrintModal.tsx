"use client";

import { Printer } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "./Button";
import { Modal } from "./Modal";

// Khi in chỉ còn lại phần #print-area, ẩn toàn bộ trang admin và hộp thoại
const PRINT_CSS = `
#print-area { display: none; }
@media print {
  @page { margin: 10mm; }
  html, body { height: auto !important; overflow: visible !important; background: #fff !important; }
  body > *:not(#print-area) { display: none !important; }
  #print-area { display: block; color: #000; }
}`;

export interface PrintModalProps {
  title: string;
  ready: boolean;
  onClose: () => void;
  /** Nút chọn, ô nhập phía trên bản xem trước; không bị in ra */
  toolbar?: ReactNode;
  children: ReactNode;
}

export function PrintModal({ title, ready, onClose, toolbar, children }: PrintModalProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <Modal title={title} onClose={onClose} className="max-w-4xl">
      <div className="space-y-4">
        {toolbar}
        <div className="max-h-[45vh] overflow-auto rounded-lg border border-slate-200 p-4">{children}</div>
        <div className="flex justify-end gap-2">
          <Button variant="neutral" onClick={onClose}>
            Đóng
          </Button>
          <Button disabled={!ready} onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            In
          </Button>
        </div>
      </div>
      {mounted &&
        ready &&
        createPortal(
          <div id="print-area">
            <style>{PRINT_CSS}</style>
            {children}
          </div>,
          document.body,
        )}
    </Modal>
  );
}
