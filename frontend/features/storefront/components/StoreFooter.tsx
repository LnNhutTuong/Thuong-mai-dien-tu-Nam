import { ShieldCheck } from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import Link from "next/link";

export interface StoreFooterProps {
  noMarginTop?: boolean;
}

export function StoreFooter({ noMarginTop = false }: StoreFooterProps) {
  return (
    <footer
      className={`relative overflow-hidden bg-[#3B100C] text-amber-50 ${
        noMarginTop ? "mt-0 border-t border-amber-200/15" : "mt-20"
      }`}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-cover bg-[center_85%]"
        style={{ backgroundImage: "url('/images/prod-say-lanh.jpg')" }}
      />
      <div aria-hidden="true" className="absolute inset-0" style={{ backgroundColor: "rgba(59, 16, 12, 0.76)" }} />

      <div className="relative z-10 mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-3 sm:px-6">
        <div className="space-y-3">
          <div className="inline-flex flex-col items-center text-center">
            <BrandLogo className="h-20 w-auto" darkText={false} />
            <div className="mt-1 font-sans text-[11px] font-normal text-amber-200">mocchithao.com</div>
          </div>
          <p className="text-xs leading-relaxed text-amber-100">
            Linh chi tự nhiên — Nền tảng Thương mại Dược liệu Nấm Vân Chi Đỏ (<em>Pycnoporus sanguineus</em>) minh bạch dữ liệu IoT SCADA &amp; chuẩn truy xuất Quốc gia.
          </p>
        </div>

        <div className="space-y-2.5 text-xs">
          <p className="font-sans text-sm font-bold uppercase tracking-wide text-white">Danh mục dược liệu</p>
          <ul className="space-y-1.5 text-amber-100">
            <li><Link href="/shop?category=SAY-LANH#catalog-section" className="hover:text-white">Nấm Vân Chi Đỏ Sấy Lạnh</Link></li>
            <li><Link href="/shop?category=TRA-THAO-DUOC#catalog-section" className="hover:text-white">Trà Túi Lọc Thảo Dược</Link></li>
            <li><Link href="/shop?category=CAO-VIEN#catalog-section" className="hover:text-white">Cao Chiết &amp; Viên Nang</Link></li>
            <li><Link href="/shop?category=COMBO#catalog-section" className="hover:text-white">Combo Quà Tặng Sức Khỏe</Link></li>
          </ul>
        </div>

        <div className="space-y-2.5 text-xs">
          <p className="font-sans text-sm font-bold uppercase tracking-wide text-white">Chuẩn chất lượng</p>
          <div className="flex items-start gap-2 text-amber-100">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <span>GACP-WHO · Kiểm nghiệm Viện Pasteur · TCVN 12850 / 13274 / GS1 Việt Nam</span>
          </div>
        </div>
      </div>

      <div className="relative z-10 border-t border-white/15 bg-[#2A0A07] py-4 text-center text-xs text-amber-100">
        © 2026 Mộc Chi Thảo (mocchithao.com) — Linh chi tự nhiên · Nấm Vân Chi Đỏ
      </div>
    </footer>
  );
}
