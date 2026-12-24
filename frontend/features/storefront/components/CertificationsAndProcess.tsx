"use client";

import { Award, Cpu, Flame, QrCode, ShieldCheck, Snowflake, Sparkles } from "lucide-react";

const CERTIFICATIONS = [
  {
    code: "GACP-WHO",
    title: "Chuẩn thực hành nuôi trồng",
    desc: "Kiểm soát toàn bộ vòng đời cơ chất, phòng sạch HEPA áp suất dương và nhật ký lô sản xuất khép kín.",
    icon: ShieldCheck,
  },
  {
    code: "VIỆN PASTEUR",
    title: "Kiểm nghiệm an toàn thực phẩm",
    desc: "Đạt chỉ tiêu vi sinh, không tồn dư kim loại nặng và không chất bảo quản trên từng lô xuất xưởng.",
    icon: Award,
  },
  {
    code: "AI VISION",
    title: "Sàng lọc sạch mốc tự động",
    desc: "Camera AI nhận diện bề mặt tai nấm 24/7 giúp loại bỏ sớm phôi lỗi trước khi thu hoạch và đóng gói.",
    icon: Sparkles,
  },
  {
    code: "GS1 / TCVN 12850",
    title: "Truy xuất nguồn gốc 2 lớp",
    desc: "Mỗi hộp dược liệu gắn mã lô FEFO và chữ ký số SHA-256 liên thông hồ sơ TXNG Quốc gia.",
    icon: QrCode,
  },
] as const;

const PROCESS_STEPS = [
  {
    step: "01",
    title: "Hấp tiệt trùng PT100 · 121°C",
    desc: "Cơ chất lõi ngô & mùn cưa cao su được tiệt trùng sâu theo cảm biến PT100 ghi log tự động.",
    icon: Flame,
  },
  {
    step: "02",
    title: "Ươm sợi & Ra quả thể IoT",
    desc: "Nhà nấm duy trì ổn định nhiệt độ, độ ẩm, CO₂ và áp suất dương HEPA qua hệ thống SCADA.",
    icon: Cpu,
  },
  {
    step: "03",
    title: "Sấy lạnh bơm nhiệt · 25°C",
    desc: "Sấy lạnh nhiệt độ thấp bảo toàn tối đa sắc tố đỏ Cinnabarin, hoạt chất Beta-Glucan và hương thơm tự nhiên.",
    icon: Snowflake,
  },
  {
    step: "04",
    title: "Chốt SHA-256 & Xuất kho FEFO",
    desc: "Dữ liệu cảm biến của từng lô được băm SHA-256 bất biến và ưu tiên xuất kho theo hạn sử dụng gần nhất.",
    icon: QrCode,
  },
] as const;

export function CertificationsAndProcess() {
  return (
    <div className="w-full overflow-hidden">
      {/* Phân đoạn 1: Chứng nhận — Vòng tròn elip quấn đan chéo tự nhiên (SVG nét mảnh) */}
      <section className="relative overflow-hidden bg-[#33100C] py-20 text-white sm:py-28">
        <img
          src="/images/prod-tra.jpg"
          alt="Trà Nấm Vân Chi Đỏ Mộc Chi Thảo"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{ backgroundColor: "rgba(48, 14, 10, 0.72)" }}
        />

        <div className="relative z-10 mx-auto max-w-[1600px] space-y-16 px-6 sm:px-10">
          <div className="space-y-2 text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
              Minh bạch bằng dữ liệu khoa học
            </p>
            <h2 className="text-2xl font-bold uppercase text-white drop-shadow sm:text-4xl">
              Chứng nhận chất lượng &amp; kiểm định
            </h2>
          </div>

          <div className="grid justify-items-center gap-12 sm:grid-cols-2 lg:grid-cols-4 lg:gap-10">
            {CERTIFICATIONS.map(({ code, title, desc, icon: Icon }) => (
              <div
                key={code}
                className="group relative flex h-80 w-80 flex-col items-center justify-center p-10 text-center"
              >
                {/* 3 vòng elip quấn đan chéo mềm mại như nét vẽ tay */}
                <svg
                  viewBox="0 0 320 320"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full overflow-visible transition-transform duration-700 ease-out group-hover:scale-105"
                >
                  <ellipse
                    cx="160"
                    cy="160"
                    rx="154"
                    ry="138"
                    transform="rotate(-24 160 160)"
                    fill="rgba(42, 10, 7, 0.42)"
                    stroke="rgba(255, 255, 255, 0.85)"
                    strokeWidth="1.25"
                  />
                  <ellipse
                    cx="160"
                    cy="160"
                    rx="140"
                    ry="154"
                    transform="rotate(26 160 160)"
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.72)"
                    strokeWidth="1.15"
                  />
                  <ellipse
                    cx="160"
                    cy="160"
                    rx="150"
                    ry="145"
                    transform="rotate(6 160 160)"
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.52)"
                    strokeWidth="1"
                  />
                </svg>

                <div className="relative z-10 flex flex-col items-center space-y-2.5 px-3">
                  <Icon className="h-7 w-7 text-amber-300 transition-transform duration-300 group-hover:scale-110" />
                  <span className="text-xs font-bold uppercase tracking-widest text-amber-300">
                    {code}
                  </span>
                  <h3 className="text-base font-bold uppercase leading-snug text-white [text-wrap:balance]">
                    {title}
                  </h3>
                  <p className="text-[13px] leading-relaxed text-amber-50 [text-wrap:pretty]">
                    {desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Phân đoạn 2: Quy trình Sấy lạnh 25°C — 2 bước trái · Ảnh nấm trung tâm lớn · 2 bước phải */}
      <section className="relative bg-cream py-20 text-stone-900 sm:py-28">
        <div className="mx-auto max-w-[1600px] space-y-16 px-6 sm:px-10">
          <div className="space-y-2 text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-[#8B261D]">
              Chuẩn quy trình khép kín
            </p>
            <h2 className="text-2xl font-bold uppercase text-stone-900 sm:text-4xl">
              Quy trình nuôi trồng &amp; sấy lạnh 25°C
            </h2>
          </div>

          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-12">
            {/* Cột trái: Bước 01 & 02 */}
            <div className="space-y-14 lg:col-span-4">
              {PROCESS_STEPS.slice(0, 2).map(({ step, title, desc, icon: Icon }) => (
                <div key={step} className="group flex flex-col items-center text-center">
                  <div className="relative mb-5 flex h-24 w-24 items-center justify-center">
                    <svg
                      viewBox="0 0 96 96"
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible transition-transform duration-500 group-hover:scale-110"
                    >
                      <ellipse
                        cx="48"
                        cy="48"
                        rx="44"
                        ry="40"
                        transform="rotate(-18 48 48)"
                        fill="rgba(139, 38, 29, 0.08)"
                        stroke="rgba(139, 38, 29, 0.72)"
                        strokeWidth="1.5"
                      />
                      <ellipse
                        cx="48"
                        cy="48"
                        rx="40"
                        ry="44"
                        transform="rotate(22 48 48)"
                        fill="none"
                        stroke="rgba(139, 38, 29, 0.45)"
                        strokeWidth="1.2"
                      />
                    </svg>
                    <Icon className="relative z-10 h-9 w-9 text-[#8B261D]" />
                    <span className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full bg-[#8B261D] text-xs font-bold tabular-nums text-white shadow-sm">
                      {step}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold uppercase leading-snug text-[#8B261D]">
                    {title}
                  </h3>
                  <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-stone-700 [text-wrap:pretty]">
                    {desc}
                  </p>
                </div>
              ))}
            </div>

            {/* Cột giữa: Ảnh trung tâm Nấm Vân Chi Đỏ lớn nổi bật */}
            <div className="lg:col-span-4">
              <div className="mx-auto max-w-lg overflow-hidden rounded-3xl bg-cream-deep shadow-[0_24px_56px_-20px_rgba(92,24,18,0.28)]">
                <img
                  src="/images/hero-farm-harvest.jpg"
                  alt="Quy trình nuôi trồng Nấm Vân Chi Đỏ Mộc Chi Thảo"
                  className="h-96 w-full object-cover transition-transform duration-700 hover:scale-105 sm:h-[500px]"
                />
              </div>
            </div>

            {/* Cột phải: Bước 03 & 04 */}
            <div className="space-y-14 lg:col-span-4">
              {PROCESS_STEPS.slice(2, 4).map(({ step, title, desc, icon: Icon }) => (
                <div key={step} className="group flex flex-col items-center text-center">
                  <div className="relative mb-5 flex h-24 w-24 items-center justify-center">
                    <svg
                      viewBox="0 0 96 96"
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible transition-transform duration-500 group-hover:scale-110"
                    >
                      <ellipse
                        cx="48"
                        cy="48"
                        rx="44"
                        ry="40"
                        transform="rotate(-18 48 48)"
                        fill="rgba(139, 38, 29, 0.08)"
                        stroke="rgba(139, 38, 29, 0.72)"
                        strokeWidth="1.5"
                      />
                      <ellipse
                        cx="48"
                        cy="48"
                        rx="40"
                        ry="44"
                        transform="rotate(22 48 48)"
                        fill="none"
                        stroke="rgba(139, 38, 29, 0.45)"
                        strokeWidth="1.2"
                      />
                    </svg>
                    <Icon className="relative z-10 h-9 w-9 text-[#8B261D]" />
                    <span className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full bg-[#8B261D] text-xs font-bold tabular-nums text-white shadow-sm">
                      {step}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold uppercase leading-snug text-[#8B261D]">
                    {title}
                  </h3>
                  <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-stone-700 [text-wrap:pretty]">
                    {desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
