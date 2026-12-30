import "./globals.css";
import type { Metadata } from "next";
import { Lora } from "next/font/google";
import { Toaster } from "sonner";

const lora = Lora({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-lora",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Mộc Chi Thảo — Linh chi tự nhiên (mocchithao.com)",
  description: "mocchithao.com — Thương mại Điện tử Nấm Vân Chi Đỏ & Linh chi tự nhiên",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${lora.variable} ${lora.className}`}>
      <body className="min-h-screen bg-slate-50 font-sans text-sm text-slate-900 antialiased">
        {children}
        <Toaster
          position="top-right"
          richColors
          closeButton
          toastOptions={{
            classNames: {
              toast: "rounded-xl border border-slate-200 shadow-lg font-sans",
              title: "text-sm font-medium",
              description: "text-xs opacity-90",
            },
          }}
        />
      </body>
    </html>
  );
}
