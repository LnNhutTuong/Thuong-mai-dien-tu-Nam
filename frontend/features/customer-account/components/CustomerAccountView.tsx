"use client";

import { ChevronRight, LogOut, MapPin, Package, Sparkles, User } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { useCustomerAccount } from "../hooks/useCustomerAccount";
import { AccountProfileView } from "./AccountProfileView";
import { AddressBookView } from "./AddressBookView";
import { LoyaltyBadge } from "./LoyaltyBadge";
import { OrderHistoryView } from "./OrderHistoryView";

type TabKey = "profile" | "orders" | "addresses";

export function CustomerAccountView() {
  const {
    profile,
    addresses,
    orders,
    loyaltyTxs,
    loading,
    busy,
    error,
    saveProfile,
    addAddress,
    setDefaultAddress,
    removeAddress,
    downloadInvoice,
    cancelOrder,
    claimQrPoints,
    logout,
  } = useCustomerAccount();

  const router = useRouter();
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab");
  const [tab, setTab] = useState<TabKey>(
    urlTab === "orders" || urlTab === "addresses" ? urlTab : "profile",
  );

  useEffect(() => {
    if (urlTab === "orders" || urlTab === "addresses") {
      setTab(urlTab);
    } else {
      setTab("profile");
    }
  }, [urlTab]);

  function selectTab(next: TabKey) {
    setTab(next);
    const target = next === "profile" ? "/shop/account" : `/shop/account?tab=${next}`;
    router.replace(target, { scroll: false });
  }

  if (loading && !profile) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-72 animate-pulse rounded-2xl bg-white lg:col-span-4 xl:col-span-3" />
          <div className="space-y-4 lg:col-span-8 xl:col-span-9">
            <div className="h-52 animate-pulse rounded-2xl bg-white" />
            <div className="h-64 animate-pulse rounded-2xl bg-white" />
          </div>
        </div>
      </main>
    );
  }

  if (!profile) return null;

  const navItems: ReadonlyArray<{
    key: TabKey;
    label: string;
    icon: typeof User;
    count?: number;
  }> = [
    { key: "profile", label: "Hồ sơ & Điểm thưởng", icon: User },
    { key: "orders", label: "Đơn hàng của tôi", icon: Package, count: orders.length },
    { key: "addresses", label: "Sổ địa chỉ", icon: MapPin, count: addresses.length },
  ];

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {error && (
        <div className="mb-6">
          <Alert message={error} />
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Cột trái: Thẻ nhận diện & Điều hướng tài khoản */}
        <aside className="overflow-hidden rounded-2xl border border-[#E6D7CC] bg-white shadow-sm lg:sticky lg:top-24 lg:col-span-4 xl:col-span-3">
          <div className="relative overflow-hidden bg-gradient-to-br from-[#6A1B15] via-[#83251D] to-[#51130E] px-5 pt-6 pb-5 text-white">
            <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-[#F5D5B8]/15 blur-xl" />
            <div className="relative flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 font-serif text-lg font-bold text-[#FCE3C8] ring-2 ring-[#E6C28B]/45 backdrop-blur-xs">
                {profile.fullName.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-base font-bold leading-snug text-white break-words">
                  {profile.fullName}
                </h1>
                <p className="mt-0.5 truncate text-xs text-amber-100/80">
                  {profile.phone || profile.email}
                </p>
              </div>
            </div>

            <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3.5">
              <LoyaltyBadge
                tier={profile.loyaltyTier}
                label={profile.loyaltyTierLabel}
                discountPercent={profile.discountPercent}
                size="sm"
              />
              <span className="inline-flex items-center gap-1 rounded-full bg-white/12 px-2.5 py-1 text-xs font-semibold text-[#F9D8A7] tabular-nums">
                <Sparkles className="h-3.5 w-3.5" />
                {profile.loyaltyPoints.toLocaleString("vi-VN")} điểm
              </span>
            </div>
          </div>

          <nav
            aria-label="Điều hướng tài khoản"
            className="p-2.5"
          >
            <ul className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.key;
                return (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={() => selectTab(item.key)}
                      className={`group flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm transition-all ${
                        active
                          ? "bg-[#FDF2EE] font-semibold text-[#8D2C22] shadow-2xs ring-1 ring-[#8D2C22]/15"
                          : "font-medium text-stone-600 hover:bg-[#FAF6F1] hover:text-stone-900"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon
                          className={`h-4 w-4 ${
                            active
                              ? "text-[#9E3F35]"
                              : "text-stone-400 group-hover:text-stone-600"
                          }`}
                        />
                        <span>{item.label}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        {typeof item.count === "number" && item.count > 0 && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                              active
                                ? "bg-[#9E3F35] text-white"
                                : "bg-stone-100 text-stone-600"
                            }`}
                          >
                            {item.count}
                          </span>
                        )}
                        <ChevronRight
                          className={`h-3.5 w-3.5 transition-transform ${
                            active
                              ? "translate-x-0.5 text-[#9E3F35]"
                              : "text-stone-300 group-hover:text-stone-500"
                          }`}
                        />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="border-t border-stone-100 p-2.5">
            <button
              type="button"
              onClick={logout}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-stone-500 transition-colors hover:bg-rose-50/70 hover:text-[#9E3F35]"
            >
              <LogOut className="h-4 w-4" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </aside>

        {/* Cột phải: Nội dung chi tiết */}
        <div className="min-w-0 lg:col-span-8 xl:col-span-9">
          {tab === "profile" && (
            <AccountProfileView
              profile={profile}
              loyaltyTxs={loyaltyTxs}
              busy={busy}
              onSaveProfile={saveProfile}
              onClaimQr={claimQrPoints}
            />
          )}
          {tab === "orders" && (
            <OrderHistoryView
              orders={orders}
              busy={busy}
              onDownloadPdf={downloadInvoice}
              onCancelOrder={cancelOrder}
            />
          )}
          {tab === "addresses" && (
            <AddressBookView
              addresses={addresses}
              defaultName={profile.fullName}
              defaultPhone={profile.phone ?? ""}
              busy={busy}
              onAdd={addAddress}
              onSetDefault={setDefaultAddress}
              onRemove={removeAddress}
            />
          )}
        </div>
      </div>
    </main>
  );
}
