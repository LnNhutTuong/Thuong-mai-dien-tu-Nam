"use client";

import { ArrowLeft, ArrowRight, KeyRound, Phone, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useCustomerAuth } from "../hooks/useCustomerAuth";

function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function ZaloLogo() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5 shrink-0" aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="#0068FF" />
      <path
        fill="#FFFFFF"
        d="M24 8.5c-9.1 0-16.5 6.4-16.5 14.3 0 4.5 2.4 8.5 6.2 11.1-.3 2.1-1.2 4.1-2.2 5.4-.3.4 0 .9.5.8 2.9-.5 5.8-1.8 7.6-3.1 1.4.3 2.9.5 4.4.5 9.1 0 16.5-6.4 16.5-14.3S33.1 8.5 24 8.5z"
      />
      <text
        x="24"
        y="26.5"
        textAnchor="middle"
        fill="#0068FF"
        fontSize="11.5"
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        Zalo
      </text>
    </svg>
  );
}

export function ShopLoginView() {
  const {
    phone,
    setPhone,
    otp,
    setOtp,
    fullName,
    setFullName,
    step,
    setStep,
    devOtp,
    countdown,
    loading,
    error,
    setError,
    sendOtp,
    confirmOtp,
    loginWithOAuth,
  } = useCustomerAuth();

  const [oauthDialog, setOauthDialog] = useState<"google" | "zalo" | null>(null);
  const [oauthName, setOauthName] = useState("");
  const [oauthEmail, setOauthEmail] = useState("");

  return (
    <main className="flex min-h-[82vh] w-full items-center justify-center bg-[#FBF7F2] px-4 py-6 sm:px-6">
      <div className="mx-auto grid w-full max-w-4xl overflow-hidden rounded-3xl border border-[#E6D7CC] bg-white shadow-[0_20px_50px_-15px_rgba(61,15,10,0.12)] md:grid-cols-12">
        {/* Cột trái: Ảnh sản phẩm + chữ ngắn gọn ở sát đáy */}
        <aside className="relative flex min-h-[260px] flex-col justify-between overflow-hidden bg-[#2B0907] p-6 text-white md:col-span-6 md:min-h-[460px]">
          <img
            src="/images/login-side.jpg"
            alt="Dược liệu Nấm Vân Chi Đỏ Mộc Chi Thảo"
            className="animate-cinematic-pan absolute inset-0 h-full w-full object-cover object-center"
          />
          <div className="animate-warm-glow pointer-events-none absolute -inset-6 bg-[radial-gradient(circle_at_35%_25%,rgba(255,214,165,0.45),transparent_58%)]" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1E0504]/85 via-transparent to-[#1E0504]/45" />

          <div className="relative z-10 flex items-center gap-2.5">
            <img
              src="/images/moc-chi-thao-logo.png"
              alt="Mộc Chi Thảo"
              className="h-9 w-9 rounded-full object-cover shadow-sm"
            />
            <span className="font-serif text-xs font-bold tracking-[0.16em] text-amber-50 uppercase">
              Mộc Chi Thảo
            </span>
          </div>

          <div className="relative z-10">
            <h2 className="font-serif text-xl leading-snug font-semibold text-white sm:text-2xl">
              Nấm Vân Chi Đỏ
              <span className="block text-sm font-normal text-[#F5D5B8]">
                Tinh túy dược liệu từ thiên nhiên
              </span>
            </h2>
          </div>
        </aside>

        {/* Cột phải: Form đăng nhập gọn gàng */}
        <section className="flex flex-col justify-between bg-[#FAF6F1] p-5 sm:p-7 md:col-span-6">
          <div className="flex items-center justify-between text-xs">
            <Link
              href="/shop"
              className="inline-flex items-center gap-1.5 font-medium text-stone-500 transition-colors hover:text-[#8D2C22]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Về cửa hàng</span>
            </Link>
          </div>

          <div className="my-4 rounded-2xl border border-[#EDE1D7] bg-white p-5 shadow-2xs sm:p-6">
            <div className="mb-4">
              <h1 className="font-serif text-xl font-bold text-[#3B100C]">
                Đăng nhập
              </h1>
            </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {step === "phone" ? (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void sendOtp();
            }}
            className="space-y-4"
          >
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                Số điện thoại di động
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setError(null);
                  }}
                  placeholder="Ví dụ: 0909123456"
                  className="w-full rounded-xl border border-[#E2D3C8] bg-white py-3 pl-10 pr-3.5 text-sm text-stone-900 placeholder:text-stone-400 shadow-2xs transition-colors focus:border-[#9E3F35] focus:ring-2 focus:ring-[#9E3F35]/12 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#8D2C22] to-[#A63D32] py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 disabled:opacity-60"
            >
              <span>{loading ? "Đang gửi mã OTP..." : "Nhận mã xác thực OTP"}</span>
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>
        ) : (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void confirmOtp();
            }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between rounded-xl border border-[#E6D7CC] bg-[#FAF4EE] px-3.5 py-2.5 text-xs">
              <span className="text-stone-600">
                Số điện thoại: <strong className="text-stone-900">{phone}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setStep("phone");
                  setOtp("");
                  setError(null);
                }}
                className="cursor-pointer font-semibold text-[#9E3F35] hover:underline"
              >
                Đổi SĐT
              </button>
            </div>

            {devOtp && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 text-xs text-emerald-900">
                Mã OTP thử nghiệm:{" "}
                <button
                  type="button"
                  onClick={() => setOtp(devOtp)}
                  className="ml-1 cursor-pointer rounded-lg bg-emerald-700 px-2.5 py-0.5 font-mono font-bold text-white transition-colors hover:bg-emerald-800"
                >
                  {devOtp}
                </button>{" "}
                <span className="text-[11px] text-emerald-700">(bấm để điền nhanh)</span>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                Mã OTP (6 chữ số)
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => {
                    setOtp(e.target.value.replace(/[^0-9]/g, "").slice(0, 6));
                    setError(null);
                  }}
                  placeholder="Nhập 6 số OTP"
                  className="w-full rounded-xl border border-[#E2D3C8] bg-white py-3 pl-10 pr-3.5 font-mono text-base font-bold tracking-[0.25em] text-stone-900 transition-colors focus:border-[#9E3F35] focus:ring-2 focus:ring-[#9E3F35]/12 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                Họ và tên <span className="font-normal text-stone-400">(nếu là tài khoản mới)</span>
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ví dụ: Nguyễn Văn An"
                className="w-full rounded-xl border border-[#E2D3C8] bg-white px-3.5 py-2.5 text-sm text-stone-900 transition-colors focus:border-[#9E3F35] focus:ring-2 focus:ring-[#9E3F35]/12 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#8D2C22] to-[#A63D32] py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 disabled:opacity-60"
            >
              <span>{loading ? "Đang xác thực..." : "Xác nhận & Đăng nhập"}</span>
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>

            <div className="text-center text-xs text-stone-500">
              {countdown > 0 ? (
                <span>
                  Mã có hiệu lực trong{" "}
                  <strong className="font-mono text-stone-800">
                    {Math.floor(countdown / 60)}:{String(countdown % 60).padStart(2, "0")}
                  </strong>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void sendOtp()}
                  className="cursor-pointer font-semibold text-[#9E3F35] hover:underline"
                >
                  Gửi lại mã OTP mới
                </button>
              )}
            </div>
          </form>
        )}

            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#E4D5CA]" />
              <span className="text-[11px] font-medium text-stone-400">
                Hoặc
              </span>
              <div className="h-px flex-1 bg-[#E4D5CA]" />
            </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setOauthDialog("google");
              setOauthName("Khách hàng Google");
              setOauthEmail("khachhang@gmail.com");
            }}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E2D3C8] bg-white px-4 py-2.5 text-xs font-semibold text-stone-700 shadow-2xs transition-colors hover:border-[#9E3F35]/40 hover:bg-[#FAF4EE] disabled:opacity-60"
          >
            <GoogleLogo />
            <span>Google</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setOauthDialog("zalo");
              setOauthName("Khách hàng Zalo");
              setOauthEmail("");
            }}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E2D3C8] bg-white px-4 py-2.5 text-xs font-semibold text-stone-700 shadow-2xs transition-colors hover:border-[#0068FF]/40 hover:bg-[#F2F7FF] disabled:opacity-60"
          >
            <ZaloLogo />
            <span>Zalo</span>
          </button>
        </div>

        {oauthDialog && (
          <div className="mt-4 space-y-3 rounded-2xl border border-[#E7D8CE] bg-[#FAF4EE] p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-stone-900">
              {oauthDialog === "google" ? <GoogleLogo /> : <ZaloLogo />}
              <span>Tiếp tục với {oauthDialog === "google" ? "Google" : "Zalo"}</span>
            </div>
            <input
              type="text"
              value={oauthName}
              onChange={(e) => setOauthName(e.target.value)}
              placeholder="Họ tên hiển thị"
              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs focus:border-[#9E3F35] focus:outline-none"
            />
            {oauthDialog === "google" && (
              <input
                type="email"
                value={oauthEmail}
                onChange={(e) => setOauthEmail(e.target.value)}
                placeholder="Email Google"
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs focus:border-[#9E3F35] focus:outline-none"
              />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOauthDialog(null)}
                className="flex-1 cursor-pointer rounded-xl border border-stone-200 bg-white py-2 text-xs font-semibold text-stone-600 hover:bg-stone-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={loading || !oauthName.trim()}
                onClick={() => {
                  const p = oauthDialog;
                  setOauthDialog(null);
                  void loginWithOAuth(p, oauthName.trim(), oauthEmail.trim() || undefined);
                }}
                className="flex-1 cursor-pointer rounded-xl bg-[#9E3F35] py-2 text-xs font-semibold text-white hover:bg-[#823229]"
              >
                Tiếp tục
              </button>
            </div>
          </div>
        )}

          </div>

          <div className="flex items-center justify-between text-[11px] text-stone-500">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>Bảo mật OTP</span>
            </span>
            <Link href="/shop/track-order" className="font-semibold text-[#8D2C22] hover:underline">
              Tra cứu đơn hàng ↗
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
