import "./globals.css";
import type { Metadata } from "next";
import { Be_Vietnam_Pro, Playfair_Display } from "next/font/google";
import { Toaster } from "sonner";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const playfairDisplay = Playfair_Display({
  subsets: ["vietnamese", "latin"],
  weight: ["500", "600", "700"],
  variable: "--font-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Mộc Chi Thảo — Linh chi tự nhiên (mocchithao.com)",
  description: "mocchithao.com — Thương mại Điện tử Nấm Vân Chi Đỏ & Linh chi tự nhiên",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${beVietnamPro.variable} ${playfairDisplay.variable}`}>
      <body className={`${beVietnamPro.className} min-h-screen bg-slate-50 text-sm text-slate-900 antialiased`}>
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
