import "./globals.css";
import type { Metadata } from "next";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: "Mekong Green AI — Admin",
  description: "ERP / WMS Nấm Vân Chi Đỏ",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
        <Toaster
          position="top-right"
          richColors
          closeButton
          toastOptions={{
            classNames: {
              toast: "rounded-xl border border-slate-200 shadow-lg font-sans",
              title: "text-lg font-medium",
              description: "text-md opacity-90",
            },
          }}
        />
      </body>
    </html>
  );
}
