import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Mekong Green AI — Admin", description: "ERP / WMS Nấm Vân Chi Đỏ" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body className="min-h-screen bg-gray-50 text-gray-900">{children}</body>
    </html>
  );
}
