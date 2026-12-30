"use client";

import { ArrowDownLeft, ArrowUpRight, Check, Gift, QrCode, Save, Sparkles, User } from "lucide-react";
import { useEffect, useState } from "react";
import type { CustomerProfile, LoyaltyTransaction } from "../types";
import { LoyaltyBadge } from "./LoyaltyBadge";

export interface AccountProfileViewProps {
  profile: CustomerProfile;
  loyaltyTxs: LoyaltyTransaction[];
  busy: boolean;
  onSaveProfile: (input: { fullName?: string; email?: string; phone?: string }) => Promise<boolean>;
  onClaimQr: (qrSerial: string, batchCode?: string) => Promise<boolean>;
}

const TIER_MILESTONES = [
  { code: "dong", label: "Đồng", pts: 0, benefit: "1 điểm / 10.000đ" },
  { code: "bac", label: "Bạc", pts: 500, benefit: "Ưu đãi 3% mọi đơn" },
  { code: "vang", label: "Vàng", pts: 2000, benefit: "Ưu đãi 5% mọi đơn" },
  { code: "kim_cuong", label: "Kim cương", pts: 5000, benefit: "Ưu đãi 8% + Freeship" },
];

export function AccountProfileView({
  profile,
  loyaltyTxs,
  busy,
  onSaveProfile,
  onClaimQr,
}: AccountProfileViewProps) {
  const [fullName, setFullName] = useState(profile.fullName);
  const [email, setEmail] = useState(profile.email ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [qrSerial, setQrSerial] = useState("");
  const [batchCode, setBatchCode] = useState("");

  useEffect(() => {
    setFullName(profile.fullName);
    setEmail(profile.email ?? "");
    setPhone(profile.phone ?? "");
  }, [profile]);

  const progressPercent = profile.nextTier
    ? Math.min(
        100,
        Math.round(
          (profile.lifetimePoints / (profile.lifetimePoints + profile.pointsToNextTier)) * 100,
        ),
      )
    : 100;

  return (
    <div className="space-y-6">
      {/* Thẻ Hạng thành viên & Quyền lợi (tông kem ấm hài hòa) */}
      <section className="overflow-hidden rounded-2xl border border-[#E7D8CE] bg-white shadow-xs">
        <div className="bg-gradient-to-br from-[#FFFDF9] via-[#FCF6EE] to-[#F6EAE2] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9E3F35]/80">
                Chương trình khách hàng thân thiết
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                <h2 className="font-serif text-xl font-bold text-stone-900">
                  Quyền lợi thành viên
                </h2>
                <LoyaltyBadge
                  tier={profile.loyaltyTier}
                  label={profile.loyaltyTierLabel}
                  discountPercent={profile.discountPercent}
                  size="sm"
                />
              </div>
              <p className="mt-1.5 text-xs text-stone-600">
                {profile.nextTierLabel ? (
                  <>
                    Tích lũy thêm{" "}
                    <strong className="text-stone-900">
                      {profile.pointsToNextTier.toLocaleString("vi-VN")} điểm
                    </strong>{" "}
                    để thăng lên{" "}
                    <strong className="text-[#9E3F35]">{profile.nextTierLabel}</strong>
                  </>
                ) : (
                  "Chúc mừng! Bạn đang ở hạng thành viên cao nhất — Kim cương."
                )}
              </p>
            </div>

            <div className="rounded-2xl border border-[#EADAD0] bg-white/90 px-4 py-3 text-right shadow-2xs">
              <div className="text-[11px] font-medium text-stone-500">Điểm khả dụng</div>
              <div className="mt-0.5 text-2xl font-bold tabular-nums text-[#9E3F35]">
                {profile.loyaltyPoints.toLocaleString("vi-VN")}
                <span className="ml-1 text-xs font-medium text-stone-500">điểm</span>
              </div>
              <div className="mt-0.5 text-[11px] text-stone-400 tabular-nums">
                Tích lũy: {profile.lifetimePoints.toLocaleString("vi-VN")} điểm
              </div>
            </div>
          </div>

          {/* Thanh tiến độ thăng hạng */}
          <div className="mt-5">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-stone-500">
              <span>Tiến độ thăng hạng</span>
              <span className="tabular-nums text-[#9E3F35]">{progressPercent}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#EDE0D7]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#C86D51] to-[#9E3F35] transition-all duration-500"
                style={{ width: `${Math.max(progressPercent, 4)}%` }}
              />
            </div>

            {/* 4 mốc hạng: chỉ làm nổi bật hạng hiện tại, các hạng khác để nhẹ nhàng */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {TIER_MILESTONES.map((m) => {
                const isCurrent = profile.loyaltyTier === m.code;
                const reached = profile.lifetimePoints >= m.pts;
                return (
                  <div
                    key={m.code}
                    className={`rounded-xl border px-3 py-2.5 text-xs transition-all ${
                      isCurrent
                        ? "border-[#9E3F35]/50 bg-white ring-2 ring-[#9E3F35]/12 shadow-xs"
                        : reached
                          ? "border-stone-200 bg-white/80"
                          : "border-stone-200/60 bg-white/45 text-stone-400"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={
                          isCurrent
                            ? "font-bold text-[#9E3F35]"
                            : reached
                              ? "font-semibold text-stone-800"
                              : "font-medium text-stone-500"
                        }
                      >
                        {m.label}
                      </span>
                      {isCurrent ? (
                        <span className="rounded-full bg-[#9E3F35] px-1.5 py-0.5 text-[9px] font-bold text-white">
                          Hiện tại
                        </span>
                      ) : reached ? (
                        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-stone-100 text-stone-600">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      ) : null}
                    </div>
                    <div
                      className={`mt-1 text-[11px] tabular-nums ${
                        isCurrent
                          ? "font-semibold text-stone-800"
                          : "font-normal text-stone-500"
                      }`}
                    >
                      {m.pts === 0 ? "Mặc định" : `Từ ${m.pts.toLocaleString("vi-VN")} điểm`}
                    </div>
                    <div
                      className={`mt-0.5 text-[11px] ${
                        isCurrent ? "text-stone-600" : "text-stone-400"
                      }`}
                    >
                      {m.benefit}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Nhập mã tem QR chính hãng nhận +50 điểm thưởng */}
        <div className="border-t border-[#F0E4DC] bg-[#FCFAF8] px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <div className="flex items-center gap-2 text-sm font-bold text-stone-900">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#9E3F35]/10 text-[#9E3F35]">
                <QrCode className="h-4 w-4" />
              </span>
              <span>Tích điểm tem QR chính hãng</span>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/70">
              +50 điểm / hộp
            </span>
          </div>
          <p className="mt-1.5 text-xs text-stone-500">
            Nhập mã Serial in trên tem chống giả ở vỏ hộp sản phẩm để xác thực và nhận điểm thưởng ngay.
          </p>

          <form
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              if (qrSerial.trim().length < 4) return;
              const ok = await onClaimQr(qrSerial.trim(), batchCode.trim() || undefined);
              if (ok) {
                setQrSerial("");
                setBatchCode("");
              }
            }}
            className="mt-3 flex flex-col gap-2.5 sm:flex-row"
          >
            <input
              type="text"
              value={qrSerial}
              onChange={(e) => setQrSerial(e.target.value)}
              placeholder="Mã Serial tem QR (vd: MCT-QR-202601)"
              className="flex-1 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#9E3F35] focus:ring-2 focus:ring-[#9E3F35]/10 focus:outline-none"
            />
            <input
              type="text"
              value={batchCode}
              onChange={(e) => setBatchCode(e.target.value)}
              placeholder="Mã lô (tùy chọn, vd: VCD-2026-012)"
              className="sm:w-52 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#9E3F35] focus:ring-2 focus:ring-[#9E3F35]/10 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || qrSerial.trim().length < 4}
              className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#9E3F35] px-5 py-2.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#823229] disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-500 disabled:shadow-none"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Nhận điểm</span>
            </button>
          </form>
        </div>
      </section>

      {/* Form cập nhật thông tin cá nhân */}
      <section className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-5 flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF3F0] text-[#9E3F35]">
            <User className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-base font-bold text-stone-900">Thông tin cá nhân</h3>
            <p className="text-xs text-stone-500">
              Dùng để tự động điền khi đặt hàng và nhận thông báo ưu đãi
            </p>
          </div>
        </div>

        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void onSaveProfile({
              fullName: fullName.trim() || undefined,
              email: email.trim(),
              phone: phone.trim(),
            });
          }}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-stone-700">Họ và tên</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-stone-200 bg-stone-50/40 px-3.5 py-2.5 text-sm text-stone-900 transition-colors focus:border-[#9E3F35] focus:bg-white focus:ring-2 focus:ring-[#9E3F35]/10 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-stone-700">Số điện thoại</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0909123456"
              className="w-full rounded-xl border border-stone-200 bg-stone-50/40 px-3.5 py-2.5 text-sm text-stone-900 transition-colors focus:border-[#9E3F35] focus:bg-white focus:ring-2 focus:ring-[#9E3F35]/10 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-stone-700">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="email@example.com"
              className="w-full rounded-xl border border-stone-200 bg-stone-50/40 px-3.5 py-2.5 text-sm text-stone-900 transition-colors focus:border-[#9E3F35] focus:bg-white focus:ring-2 focus:ring-[#9E3F35]/10 focus:outline-none"
            />
          </div>
          <div className="flex justify-end pt-1 sm:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#9E3F35] px-5 py-2.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#823229] disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Lưu thay đổi</span>
            </button>
          </div>
        </form>
      </section>

      {/* Lịch sử tích điểm */}
      <section className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF3F0] text-[#9E3F35]">
              <Gift className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-base font-bold text-stone-900">Lịch sử điểm thưởng</h3>
              <p className="text-xs text-stone-500">
                {loyaltyTxs.length} giao dịch tích lũy & sử dụng điểm
              </p>
            </div>
          </div>
        </div>

        {loyaltyTxs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50/50 py-8 text-center text-xs text-stone-500">
            Chưa có giao dịch điểm thưởng. Hoàn tất đơn hàng hoặc quét tem QR chính hãng để bắt đầu tích điểm!
          </div>
        ) : (
          <ul className="divide-y divide-stone-100">
            {loyaltyTxs.map((tx) => {
              const positive = tx.points > 0;
              return (
                <li
                  key={tx.id}
                  className="flex items-center justify-between gap-3 py-3.5 text-sm"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        positive
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-600"
                      }`}
                    >
                      {positive ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-medium text-stone-900">{tx.reason}</div>
                      <div className="text-xs text-stone-500">
                        {new Date(tx.createdAt).toLocaleString("vi-VN")}
                        {tx.referenceId ? ` · Mã: ${tx.referenceId}` : ""}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <div
                      className={`font-bold ${
                        positive ? "text-emerald-700" : "text-rose-600"
                      }`}
                    >
                      {positive ? `+${tx.points}` : tx.points} điểm
                    </div>
                    <div className="text-[11px] text-stone-400">
                      Số dư: {tx.balanceAfter.toLocaleString("vi-VN")}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
