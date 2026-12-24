"use client";

import { ArrowDown } from "lucide-react";
import { useEffect, useState } from "react";

interface HeroSlide {
  image: string;
  alt: string;
  title: string;
  subtitle: string;
  tag: string;
}

const SLIDES: readonly HeroSlide[] = [
  {
    image: "/images/hero-farm-harvest.jpg",
    alt: "Thu hoạch Nấm Vân Chi Đỏ tại nhà nấm công nghệ cao",
    title: "Tinh hoa Nấm Vân Chi Đỏ ĐBSCL",
    subtitle:
      "Nuôi trồng khép kín trong nhà nấm IoT SCADA chuẩn GACP-WHO, thu hoạch đúng độ tuổi đạt hàm lượng Cinnabarin & Beta-Glucan cao nhất.",
    tag: "Thu hoạch vụ mới · Lô VCD-2026-012",
  },
  {
    image: "/images/prod-say-lanh.jpg",
    alt: "Nấm Vân Chi Đỏ sấy lạnh bảo toàn hoạt chất",
    title: "Sấy lạnh 25°C giữ trọn dược tính",
    subtitle:
      "Công nghệ sấy lạnh bơm nhiệt bảo toàn sắc tố đỏ tự nhiên, không chất bảo quản, kiểm định sạch mốc AI Vision 100%.",
    tag: "Kiểm nghiệm Viện Pasteur · Không tồn dư",
  },
  {
    image: "/images/prod-tra.jpg",
    alt: "Thưởng thức trà Nấm Vân Chi Đỏ buổi sáng",
    title: "Chăm sóc sức khỏe mỗi ngày",
    subtitle:
      "Từ nấm sấy lạnh nguyên tai, trà túi lọc thảo dược đến cao chiết & combo quà biếu cao cấp — truy xuất nguồn gốc QR trên từng hộp.",
    tag: "Tem chống giả 2 lớp GS1 Việt Nam",
  },
];

export function HeroBannerCarousel() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % SLIDES.length);
    }, 5500);
    return () => clearInterval(timer);
  }, []);

  const current = SLIDES[index];

  function scrollToCatalog() {
    document.getElementById("catalog-section")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <section className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-stone-950">
      {/* Ảnh nền full-screen chuyển động zoom mượt từ ngoài vào trong */}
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
              className={`h-full w-full object-cover object-center ${active ? "animate-ken-burns" : ""}`}
            />
          </div>
        );
      })}

      {/* Lớp phủ tỏa tròn nhẹ tập trung giữ độ nét & màu sắc rực rỡ của ảnh nấm */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(43,9,7,0.72)_0%,rgba(43,9,7,0.28)_62%,rgba(20,5,4,0.48)_100%)]" />

      {/* Nội dung chữ cổ điển căn giữa nổi bật trên toàn ảnh */}
      <div className="relative z-10 mx-auto flex max-w-4xl flex-col items-center px-4 py-20 text-center sm:px-6">
        <div key={index} className="animate-hero-in space-y-5 text-amber-50">
          <span className="inline-flex items-center rounded-full border border-amber-200/40 bg-black/30 px-4 py-1 text-xs font-medium text-amber-100 backdrop-blur-sm">
            {current.tag}
          </span>
          <h1 className="font-sans text-3xl font-bold uppercase leading-[1.18] tracking-wide text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.5)] sm:text-5xl">
            {current.title}
          </h1>
          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-amber-50/95 drop-shadow sm:text-lg">
            {current.subtitle}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3.5 pt-3">
            <button
              type="button"
              onClick={scrollToCatalog}
              className="inline-flex items-center gap-2 rounded-full bg-mushroom px-7 py-3.5 text-sm font-semibold text-amber-50 shadow-xl transition-all duration-200 hover:-translate-y-0.5 hover:bg-mushroom-dark"
            >
              Khám phá sản phẩm <ArrowDown className="h-4 w-4" />
            </button>
            <a
              href="https://iot.megatechaiag.com/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-white/50 bg-black/25 px-6 py-3.5 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/20"
            >
              Xem nhà nấm IoT Live
            </a>
          </div>
        </div>
      </div>

      {/* Chấm chuyển slide tinh gọn ở đáy banner */}
      <div className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2">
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
