"use client";

import { ArrowRight, Building2, ShieldCheck, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

interface HeroSlide {
  image: string;
  alt: string;
  tag: string;
  title: string;
  subtitle: string;
}

const SLIDES: readonly HeroSlide[] = [
  {
    image: "/images/hero-banner-1.jpg",
    alt: "Thu hoạch Nấm Vân Chi Đỏ tại nhà nấm công nghệ cao Mộc Chi Thảo",
    tag: "Nấm Vân Chi Đỏ (Pycnoporus sanguineus) · GACP-WHO · IoT SCADA",
    title: "Dược liệu Nấm Vân Chi Đỏ chuẩn truy xuất IoT",
    subtitle:
      "Nuôi trồng khép kín trong nhà nấm điều khiển vi khí hậu tự động, hấp tiệt trùng PT100 121°C và sấy lạnh 25°C giữ nguyên hàm lượng Cinnabarin & Beta-Glucan tự nhiên.",
  },
  {
    image: "/images/hero-banner-2.jpg",
    alt: "Nấm Vân Chi Đỏ sấy lạnh 25°C bảo toàn hoạt chất",
    tag: "Kiểm nghiệm Viện Pasteur · Không tồn dư · Sạch mốc AI",
    title: "Sấy lạnh 25°C giữ trọn dược tính tự nhiên",
    subtitle:
      "Công nghệ sấy lạnh bơm nhiệt bảo toàn sắc tố đỏ Cinnabarin nguyên bản, không chất bảo quản, sàng lọc sạch mốc bằng AI Vision 100%.",
  },
  {
    image: "/images/hero-banner-3.jpg",
    alt: "Thưởng thức trà Nấm Vân Chi Đỏ Mộc Chi Thảo mỗi ngày",
    tag: "Tem chống giả 2 lớp GS1 Việt Nam · Chữ ký số SHA-256",
    title: "Chăm sóc sức khỏe mỗi ngày cùng Mộc Chi Thảo",
    subtitle:
      "Từ nấm sấy lạnh nguyên tai, trà túi lọc thảo dược, cao chiết & viên nang đến combo quà biếu cao cấp — truy xuất nguồn gốc QR trên từng hộp.",
  },
];

export interface HomeHeroProps {
  onBuyNow?: () => void;
}

export function HomeHero({ onBuyNow }: HomeHeroProps) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % SLIDES.length);
    }, 5500);
    return () => clearInterval(timer);
  }, []);

  const current = SLIDES[index];

  return (
    <section className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#2B0907] text-amber-50">
      {/* 3 ảnh nền chuyển cảnh mượt + hiệu ứng Ken Burns tràn hết 100% màn hình */}
      {SLIDES.map((slide, i) => {
        const active = i === index;
        return (
          <div
            key={slide.image}
            className={`absolute inset-0 transition-opacity duration-1000 ${
              active ? "opacity-100" : "pointer-events-none opacity-0"
            }`}
          >
              <img
              key={active ? `${slide.image}-active` : slide.image}
              src={slide.image}
              alt={slide.alt}
              className={`h-full w-full object-cover object-center brightness-110 contrast-[1.03] saturate-[1.08] ${active ? "animate-ken-burns" : ""}`}
            />
          </div>
        );
      })}

      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(43,9,7,0.34)_0%,rgba(43,9,7,0.16)_62%,rgba(20,5,4,0.32)_100%)]" />

      <div className="relative z-10 mx-auto max-w-5xl px-4 py-24 text-center sm:px-6">
        <div key={index} className="animate-hero-in space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-200/40 bg-[#2A0A07]/80 px-4 py-1.5 text-xs font-semibold text-amber-100 backdrop-blur-sm">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
            <span>{current.tag}</span>
          </div>

          <h1 className="text-4xl font-bold uppercase leading-[1.14] tracking-wide text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.78)] sm:text-5xl lg:text-6xl">
            {current.title}
          </h1>

          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-amber-50 drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)] [text-wrap:pretty] sm:text-base">
            {current.subtitle}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3.5 pt-3">
            {onBuyNow ? (
              <button
                type="button"
                onClick={onBuyNow}
                className="inline-flex items-center gap-2 rounded-full bg-mushroom px-7 py-3.5 text-sm font-bold uppercase tracking-wide text-amber-50 shadow-xl transition-all hover:-translate-y-0.5 hover:bg-mushroom-dark"
              >
                <ShoppingBag className="h-4 w-4" /> Mua ngay
              </button>
            ) : (
              <Link
                href="/shop"
                className="inline-flex items-center gap-2 rounded-full bg-mushroom px-7 py-3.5 text-sm font-bold uppercase tracking-wide text-amber-50 shadow-xl transition-all hover:-translate-y-0.5 hover:bg-mushroom-dark"
              >
                <ShoppingBag className="h-4 w-4" /> Mua ngay
              </Link>
            )}

            <Link
              href="/shop?category=PHOI-GIONG#catalog-section"
              className="inline-flex items-center gap-2 rounded-full border border-amber-200/60 bg-[#2A0A07]/75 px-6 py-3.5 text-sm font-bold uppercase tracking-wide text-amber-50 backdrop-blur-sm transition-colors hover:bg-[#3B100C]"
            >
              <Building2 className="h-4 w-4 text-amber-300" /> Hợp tác B2B / HTX
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* Chấm chuyển slide tinh gọn ở đáy banner */}
      <div className="absolute bottom-7 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2">
        {SLIDES.map((s, i) => (
          <button
            key={s.image}
            type="button"
            aria-label={`Slide ${i + 1}`}
            onClick={() => setIndex(i)}
            className={`h-2 rounded-full transition-all duration-300 ${
              i === index ? "w-8 bg-amber-200" : "w-2 bg-white/50 hover:bg-white/80"
            }`}
          />
        ))}
      </div>
    </section>
  );
}
