"use client";

import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  KeyRound,
  MapPin,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import * as service from "../service";
import type { CheckoutOrder } from "../types";

const STEPS = [
  { key: "placed", label: "Đã đặt hàng" },
  { key: "confirmed", label: "Xác nhận đơn" },
  { key: "shipping", label: "Đang giao hàng" },
  { key: "completed", label: "Hoàn thành" },
];

const STATUS_LABEL: Record<string, string> = {
  pending: "Chờ xác nhận",
  paid: "Đã thanh toán",
  confirmed: "Đã xác nhận",
  shipping: "Đang giao hàng",
  completed: "Giao thành công",
  cancelled: "Đã hủy",
};

function stepIndex(status: string): number {
  if (status === "completed") return 3;
  if (status === "shipping") return 2;
  if (status === "paid" || status === "confirmed") return 1;
  return 0;
}

function resolveProductThumb(sku: string, productName: string): string {
  const s = `${sku} ${productName}`.toLowerCase();
  if (s.includes("combo")) return "/images/prod-combo.jpg";
  if (s.includes("vien") || s.includes("viên")) return "/images/prod-vien-nang.jpg";
  if (s.includes("cao") || s.includes("chiết")) return "/images/prod-cao-vien.jpg";
  if (s.includes("tra") || s.includes("trà")) return "/images/prod-tra.jpg";
  if (s.includes("phoi") || s.includes("phôi")) return "/images/prod-phoi.jpg";
  return "/images/prod-say-lanh.jpg";
}

function resolveProductHref(sku: string, productName: string): string {
  const s = `${sku} ${productName}`.toLowerCase();
  if (s.includes("combo")) return "/shop/products/combo-qua-tang-nam-va-tra-van-chi-do";
  if (s.includes("vien") || s.includes("viên")) return "/shop/products/vien-nang-beta-glucan-van-chi-do";
  if (s.includes("cao") || s.includes("chiết")) return "/shop/products/cao-chiet-long-van-chi-do";
  if (s.includes("tra") || s.includes("trà")) return "/shop/products/tra-tui-loc-van-chi-do-30-tui";
  if (s.includes("phoi") || s.includes("phôi")) return "/shop/products/bich-phoi-giong-van-chi-do-chuan";
  if (s.includes("vcd-sl") || s.includes("sấy lạnh")) return "/shop/products/nam-van-chi-do-say-lanh-nguyen-tai";
  return `/shop/search?q=${encodeURIComponent(productName)}`;
}

function shortPaymentTag(method: string, status: string): string {
  const m =
    method === "cod"
      ? "COD"
      : method === "vietqr"
        ? "VietQR"
        : method === "vnpay"
          ? "VNPay"
          : method === "momo"
            ? "MoMo"
            : method.toUpperCase();
  const s =
    status === "paid" ? "Đã thanh toán" : status === "refunded" ? "Đã hoàn tiền" : "Chưa thanh toán";
  return `${m} · ${s}`;
}

export function TrackOrderView() {
  const [step, setStep] = useState<"phone" | "otp" | "results">("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [trackToken, setTrackToken] = useState("");
  const [orders, setOrders] = useState<CheckoutOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [cancellingCode, setCancellingCode] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [countdown]);

  async function handleSendOtp(e?: FormEvent<HTMLFormElement>) {
    e?.preventDefault();
    const cleaned = phone.replace(/[\s.-]+/g, "");
    if (!/^(03|05|07|08|09)\d{8}$/.test(cleaned)) {
      setError(
        "Số điện thoại phải gồm 10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09 (ví dụ: 0909123456)",
      );
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await service.requestTrackOrderOtp(cleaned);
      setPhone(res.phone);
      setDevOtp(res.devOtp);
      setCountdown(res.expiresInSeconds);
      setStep("otp");
      notify.success("Đã gửi mã xác thực OTP", res.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      setError("Vui lòng nhập đủ 6 chữ số mã OTP");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await service.verifyTrackOrderOtp(phone, otp.trim());
      setTrackToken(res.trackToken);
      setOrders(res.orders);
      setStep("results");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmCancel() {
    if (!cancellingCode || !trackToken) return;
    setCancelling(true);
    try {
      const updated = await service.cancelTrackedOrder(cancellingCode, trackToken);
      setOrders((prev) => prev.map((o) => (o.orderCode === updated.orderCode ? updated : o)));
      setCancellingCode(null);
      notify.success("Đã hủy đơn hàng", `Đơn ${updated.orderCode} đã được hủy và hoàn tồn kho`);
    } catch (err) {
      notify.error("Không thể hủy đơn hàng", errorMessage(err));
    } finally {
      setCancelling(false);
    }
  }

  function resetToPhone() {
    setStep("phone");
    setOtp("");
    setDevOtp(null);
    setCountdown(0);
    setTrackToken("");
    setOrders([]);
    setError(null);
  }

  if (step !== "results") {
    return (
      <main className="flex min-h-[82vh] w-full items-center justify-center bg-[#FBF7F2] px-4 py-6 sm:px-6">
        <div className="mx-auto grid w-full max-w-4xl overflow-hidden rounded-3xl border border-[#E6D7CC] bg-white shadow-[0_20px_50px_-15px_rgba(61,15,10,0.12)] md:grid-cols-12">
          {/* Cột trái: Ảnh sản phẩm + chữ ngắn gọn ở sát đáy */}
          <aside className="relative flex min-h-[260px] flex-col justify-between overflow-hidden bg-[#2B0907] p-6 text-white md:col-span-6 md:min-h-[460px]">
            <img
              src="/images/track-side.jpg"
              alt="Đóng gói giao hàng Mộc Chi Thảo"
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
                Theo dõi đơn hàng
                <span className="block text-sm font-normal text-[#F5D5B8]">
                  Nhanh chóng &amp; minh bạch từng chặng
                </span>
              </h2>
            </div>
          </aside>

          {/* Cột phải: Form tra cứu gọn gàng */}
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
                  Tra cứu đơn hàng
                </h1>
                <p className="mt-0.5 text-xs text-stone-500">
                  Nhập số điện thoại đặt hàng để nhận OTP
                </p>
              </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {step === "phone" ? (
            <form noValidate onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                  Số điện thoại đặt hàng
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
            <form noValidate onSubmit={handleVerifyOtp} className="space-y-4">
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
                  Mã xác thực OTP (6 chữ số)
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

              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#8D2C22] to-[#A63D32] py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 disabled:opacity-60"
              >
                <span>{loading ? "Đang kiểm tra..." : "Xem đơn hàng của tôi"}</span>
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
                    onClick={() => void handleSendOtp()}
                    className="cursor-pointer font-semibold text-[#9E3F35] hover:underline"
                  >
                    Gửi lại mã OTP mới
                  </button>
                )}
              </div>
            </form>
          )}

            </div>

            <div className="flex items-center justify-between text-[11px] text-stone-500">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>Bảo mật OTP</span>
              </span>
              <Link href="/shop/login" className="font-semibold text-[#8D2C22] hover:underline">
                Đăng nhập thành viên ↗
              </Link>
            </div>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-[80vh] max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-4">
        <Link
          href="/shop"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 transition-colors hover:text-[#9E3F35]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Quay lại Cửa hàng</span>
        </Link>
      </div>
      <div className="space-y-5">
          {/* Thanh tóm tắt kết quả tra cứu */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6D7CC] bg-white px-6 py-4 shadow-xs">
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FDF2EE] text-[#9E3F35]">
                <Phone className="h-5 w-5" />
              </span>
              <div>
                <h1 className="font-serif text-lg font-bold text-stone-900">
                  Đơn hàng của số {phone}
                </h1>
                <p className="text-xs text-stone-500">Tìm thấy {orders.length} đơn hàng</p>
              </div>
            </div>
            <button
              type="button"
              onClick={resetToPhone}
              className="cursor-pointer rounded-xl border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-stone-700 transition-colors hover:border-[#9E3F35] hover:text-[#9E3F35]"
            >
              Tra cứu SĐT khác
            </button>
          </div>

          {orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center space-y-3 rounded-3xl border border-stone-200/80 bg-white px-6 py-16 text-center shadow-xs">
              <ShoppingBag className="h-11 w-11 text-stone-300" />
              <p className="text-sm font-semibold text-stone-800">
                Chưa có đơn hàng nào với số điện thoại {phone}
              </p>
              <Link
                href="/shop"
                className="rounded-xl bg-[#9E3F35] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#823229]"
              >
                Khám phá sản phẩm
              </Link>
            </div>
          ) : (
            <div className="space-y-5">
              {orders.map((order) => {
                const activeIdx = stepIndex(order.status);
                const isCancelled = order.status === "cancelled";

                return (
                  <article
                    key={order.id}
                    className={`overflow-hidden rounded-2xl border bg-white shadow-xs transition-colors ${
                      isCancelled
                        ? "border-stone-200/70 opacity-85"
                        : "border-[#E6D7CC] border-l-4 border-l-[#9E3F35]"
                    }`}
                  >
                    {/* Đầu thẻ */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 bg-[#FCF9F6] px-6 py-3.5 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-stone-900">
                          {order.orderCode}
                        </span>
                        <span className="text-stone-300">·</span>
                        <span className="text-stone-500">
                          {new Date(order.createdAt).toLocaleDateString("vi-VN")}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-stone-500">
                          {shortPaymentTag(order.paymentMethod, order.paymentStatus)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-3 py-0.5 font-semibold ${
                            isCancelled
                              ? "border-stone-200 bg-stone-100 text-stone-500"
                              : order.status === "completed" || order.status === "paid"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : "border-amber-200 bg-amber-50 text-amber-800"
                          }`}
                        >
                          {order.status === "completed" ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          <span>{STATUS_LABEL[order.status] ?? order.statusLabel}</span>
                        </span>
                      </div>
                    </div>

                    {/* Thanh tiến trình 4 bước có đường nối liên tục */}
                    {!isCancelled && (
                      <div className="border-b border-stone-100 px-6 py-5">
                        <div className="relative grid grid-cols-4">
                          {/* Đường nối nền */}
                          <div className="absolute left-[12.5%] right-[12.5%] top-3.5 h-0.5 bg-stone-200" />
                          {/* Đường nối tiến độ đã qua */}
                          <div
                            className="absolute left-[12.5%] top-3.5 h-0.5 bg-[#9E3F35] transition-all duration-300"
                            style={{ width: `${(activeIdx / 3) * 75}%` }}
                          />
                          {STEPS.map((st, idx) => {
                            const done = idx <= activeIdx;
                            return (
                              <div
                                key={st.key}
                                className="relative z-10 flex flex-col items-center text-center"
                              >
                                <span
                                  className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold shadow-2xs ${
                                    done
                                      ? "bg-[#9E3F35] text-white"
                                      : "border border-stone-200 bg-white text-stone-400"
                                  }`}
                                >
                                  {done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                                </span>
                                <span
                                  className={`mt-1.5 text-[11px] ${
                                    done ? "font-semibold text-stone-900" : "text-stone-400"
                                  }`}
                                >
                                  {st.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Sản phẩm */}
                    <div className="divide-y divide-stone-100 px-6">
                      {order.items.map((it) => (
                        <div
                          key={it.id}
                          className="flex items-center justify-between gap-3 py-4 text-sm"
                        >
                          <Link
                            href={resolveProductHref(it.sku, it.productName)}
                            className="group flex min-w-0 items-center gap-3.5"
                          >
                            <img
                              src={resolveProductThumb(it.sku, it.productName)}
                              alt={it.productName}
                              className="h-14 w-14 shrink-0 rounded-xl border border-stone-200/80 bg-stone-50 object-cover transition-transform group-hover:scale-105"
                            />
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-stone-900 group-hover:text-[#9E3F35]">
                                {it.productName}
                              </div>
                              <div className="mt-0.5 text-xs text-stone-500">
                                Số lượng: {it.quantity} {it.unit}
                              </div>
                            </div>
                          </Link>
                          <div className="shrink-0 font-semibold tabular-nums text-stone-800">
                            {it.lineTotal.toLocaleString("vi-VN")} ₫
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Người nhận, địa chỉ & vận đơn */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 bg-[#FCF9F6]/60 px-6 py-3 text-xs text-stone-600">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#9E3F35]" />
                        <strong className="text-stone-900">{order.customerName}</strong>
                        {order.customerPhone && (
                          <span className="text-stone-500">({order.customerPhone})</span>
                        )}
                        {order.shippingAddress && (
                          <>
                            <span className="text-stone-300">·</span>
                            <span>{order.shippingAddress}</span>
                          </>
                        )}
                      </div>
                      {order.trackingNo && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
                          <Truck className="h-3.5 w-3.5" />
                          <span>
                            {order.shippingProvider?.toUpperCase()} · {order.trackingNo}
                          </span>
                        </span>
                      )}
                    </div>

                    {/* Tổng tiền & Hủy đơn */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 bg-stone-50/50 px-6 py-3.5">
                      <div className="flex items-baseline gap-1.5 text-xs">
                        <span className="text-stone-500">Tổng tiền:</span>
                        <span className="text-base font-bold tabular-nums text-[#9E3F35]">
                          {order.totalAmount.toLocaleString("vi-VN")} ₫
                        </span>
                      </div>
                      {(order.status === "pending" || order.status === "paid") && (
                        <button
                          type="button"
                          disabled={cancelling}
                          onClick={() => setCancellingCode(order.orderCode)}
                          className="cursor-pointer rounded-xl border border-rose-200 bg-white px-4 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50"
                        >
                          Hủy đơn hàng
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

      <ConfirmDialog
        open={Boolean(cancellingCode)}
        title="Xác nhận hủy đơn hàng"
        description={`Bạn có chắc muốn hủy đơn ${cancellingCode ?? ""}? Số lượng sản phẩm sẽ được hoàn trả lại kho ngay lập tức.`}
        confirmLabel="Xác nhận hủy đơn"
        loadingLabel="Đang hủy..."
        cancelLabel="Giữ lại đơn"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancellingCode(null)}
      />
    </main>
  );
}
