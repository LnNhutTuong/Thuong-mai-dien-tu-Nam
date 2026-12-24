"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Alert } from "@/shared/ui/Alert";
import { useBannerWheelGlide } from "../hooks/useBannerWheelGlide";
import { useStorefrontCatalog } from "../hooks/useStorefrontCatalog";
import type { StoreCatalogFilter, StoreCategory } from "../types";
import { CertificationsAndProcess } from "./CertificationsAndProcess";
import { HomeHero } from "./HomeHero";
import { LiveIotTicker } from "./LiveIotTicker";
import { StoreFooter } from "./StoreFooter";
import { StoreHeader } from "./StoreHeader";

const FEATURED_FILTER: StoreCatalogFilter = {
  categoryCode: "",
  uses: "",
  certification: "",
  weightGrams: null,
  minPrice: null,
  maxPrice: null,
  inStockOnly: false,
  search: "",
};

const CATEGORY_VISUALS: Record<string, { image: string; eyebrow: string; highlight: string }> = {
  "SAY-LANH": {
    image: "/images/prod-say-lanh.jpg",
    eyebrow: "Sấy lạnh bơm nhiệt 25°C",
    highlight: "Giữ trọn sắc tố đỏ Cinnabarin, hàm lượng Beta-Glucan cao & sạch mốc AI 100%.",
  },
  "TRA-THAO-DUOC": {
    image: "/images/prod-tra.jpg",
    eyebrow: "Tiện lợi pha uống mỗi ngày",
    highlight: "Hương vị thảo mộc thanh nhẹ, hỗ trợ thanh lọc cơ thể và tăng cường đề kháng.",
  },
  "CAO-VIEN": {
    image: "/images/prod-cao-vien.jpg",
    eyebrow: "Chiết xuất chuẩn hóa hàm lượng",
    highlight: "Dạng cao lỏng & viên nang dễ hấp thu, định lượng chính xác cho liệu trình bồi bổ.",
  },
  "PHOI-GIONG": {
    image: "/images/prod-phoi.jpg",
    eyebrow: "Hợp tác B2B & Hợp tác xã",
    highlight: "Bịch phôi giống chuẩn hóa, hấp tiệt trùng PT100 121°C tỷ lệ sống cao.",
  },
  COMBO: {
    image: "/images/prod-combo.jpg",
    eyebrow: "Quà biếu sức khỏe cao cấp",
    highlight: "Hộp quà sang trọng kết hợp nấm nguyên tai & trà thảo dược, tiết kiệm đến 12%.",
  },
};

function resolveCategoryVisual(c: StoreCategory) {
  return (
    CATEGORY_VISUALS[c.code] ?? {
      image: "/images/hero-farm-harvest.jpg",
      eyebrow: "Dược liệu Mộc Chi Thảo",
      highlight: "Nuôi trồng chuẩn GACP-WHO & truy xuất nguồn gốc minh bạch theo từng lô.",
    }
  );
}

export function StorefrontHomeView() {
  const { categories, loading, error } = useStorefrontCatalog(FEATURED_FILTER);
  useBannerWheelGlide("home-iot-ticker");

  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <StoreHeader transparentOverHero />

      <HomeHero
        onBuyNow={() =>
          document.getElementById("home-categories")?.scrollIntoView({ behavior: "smooth" })
        }
      />

      <LiveIotTicker />

      <main id="home-categories" className="mx-auto w-full max-w-[1600px] flex-1 space-y-14 px-6 py-20 sm:px-10 sm:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200/80 pb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#9E3F35]">
              Tinh hoa dược liệu Mộc Chi Thảo
            </p>
            <h2 className="mt-1.5 text-2xl font-bold uppercase text-stone-900 sm:text-3xl">
              Các dòng sản phẩm chủ lực
            </h2>
          </div>
          <Link
            href="/shop#catalog-section"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#9E3F35]/50 px-5 py-2.5 text-xs font-bold uppercase text-[#8B261D] transition-colors hover:bg-[#9E3F35] hover:text-white"
          >
            Xem toàn bộ cửa hàng <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {error && <Alert message={error} />}

        {loading ? (
          <div className="space-y-12">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-80 animate-pulse rounded-[32px] border border-stone-200 bg-white" />
            ))}
          </div>
        ) : (
          <div className="space-y-14 sm:space-y-20">
            {categories.map((cat, idx) => {
              const visual = resolveCategoryVisual(cat);
              const imageRight = idx % 2 === 1;
              const shopHref = `/shop?category=${encodeURIComponent(cat.code)}#catalog-section`;

              return (
                <article
                  key={cat.id}
                  className="group grid items-center gap-8 rounded-3xl border border-stone-200/70 bg-white p-5 transition-shadow duration-300 hover:shadow-md sm:p-7 lg:grid-cols-12 lg:gap-10"
                >
                  {/* Cột Ảnh lớn */}
                  <Link
                    href={shopHref}
                    className={`relative block h-72 overflow-hidden rounded-2xl bg-cream-deep sm:h-96 lg:col-span-6 ${
                      imageRight ? "lg:order-2" : "lg:order-1"
                    }`}
                  >
                    <img
                      src={visual.image}
                      alt={cat.name}
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    />
                    <span className="absolute bottom-3.5 left-3.5 inline-flex items-center rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-stone-800 shadow-sm">
                      {cat.productCount} sản phẩm
                    </span>
                  </Link>

                  {/* Cột Nội dung gọn nhẹ, cơ bản */}
                  <div
                    className={`space-y-4 px-2 lg:col-span-6 ${
                      imageRight ? "lg:order-1 lg:pr-4" : "lg:order-2 lg:pl-4"
                    }`}
                  >
                    <span className="text-xs font-bold uppercase tracking-widest text-[#9E3F35]">
                      {visual.eyebrow}
                    </span>

                    <h3 className="text-2xl font-bold uppercase leading-snug text-stone-900 [text-wrap:balance] sm:text-3xl">
                      <Link href={shopHref} className="transition-colors group-hover:text-[#9E3F35]">
                        {cat.name}
                      </Link>
                    </h3>

                    <p className="text-base leading-relaxed text-stone-600 [text-wrap:pretty]">
                      {cat.description ? `${cat.description}. ${visual.highlight}` : visual.highlight}
                    </p>

                    <div className="pt-1">
                      <Link
                        href={shopHref}
                        className="inline-flex items-center gap-2 rounded-full bg-[#9E3F35] px-6 py-3 text-xs font-bold uppercase tracking-wide text-white transition-colors hover:bg-[#843028]"
                      >
                        <span>Xem sản phẩm</span>
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <CertificationsAndProcess />

      <StoreFooter noMarginTop />
    </div>
  );
}
