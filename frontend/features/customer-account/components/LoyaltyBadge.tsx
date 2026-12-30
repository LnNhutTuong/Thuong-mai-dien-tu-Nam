"use client";

import { Award, Crown, Gem, Shield } from "lucide-react";
import type { LoyaltyTierCode } from "../types";

export interface LoyaltyBadgeProps {
  tier: LoyaltyTierCode;
  label: string;
  discountPercent?: number;
  size?: "sm" | "md";
}

const TIER_STYLES: Record<
  LoyaltyTierCode,
  { bg: string; text: string; border: string; icon: typeof Award }
> = {
  dong: {
    bg: "bg-[#FBF3EA]",
    text: "text-[#8F4F24]",
    border: "border-[#E6C7A8]",
    icon: Shield,
  },
  bac: {
    bg: "bg-slate-50",
    text: "text-slate-700",
    border: "border-slate-300/80",
    icon: Award,
  },
  vang: {
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-300",
    icon: Crown,
  },
  kim_cuong: {
    bg: "bg-teal-50",
    text: "text-teal-800",
    border: "border-teal-300/80",
    icon: Gem,
  },
};

export function LoyaltyBadge({ tier, label, discountPercent = 0, size = "md" }: LoyaltyBadgeProps) {
  const style = TIER_STYLES[tier] ?? TIER_STYLES.dong;
  const Icon = style.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-bold ${style.bg} ${style.text} ${style.border} ${
        size === "sm" ? "px-2.5 py-0.5 text-[11px]" : "px-3.5 py-1 text-xs"
      }`}
    >
      <Icon className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"} />
      <span>{label}</span>
      {discountPercent > 0 && (
        <span className="rounded-full bg-white/80 px-1.5 py-0.2 text-[10px]">
          Ưu đãi {discountPercent}%
        </span>
      )}
    </span>
  );
}
