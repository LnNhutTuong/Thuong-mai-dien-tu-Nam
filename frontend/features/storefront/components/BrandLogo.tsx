"use client";

import { useId } from "react";

interface BrandLogoProps {
  className?: string;
  darkText?: boolean;
}

export function BrandLogo({ className = "h-[72px] w-auto", darkText = true }: BrandLogoProps) {
  const rawId = useId();
  const cleanId = rawId.replace(/:/g, "");
  const pathId = `brand-arc-${cleanId}`;
  const gradId = `brand-grad-${cleanId}`;

  return (
    <svg
      viewBox="0 0 220 134"
      className={`${className} overflow-visible select-none`}
      role="img"
      aria-label="Mộc Chi Thảo"
    >
      <defs>
        <path id={pathId} d="M 18,100 Q 110,136 202,100" fill="none" />
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
          {darkText ? (
            <>
              <stop offset="0%" stopColor="#4A170C" />
              <stop offset="50%" stopColor="#6D2413" />
              <stop offset="100%" stopColor="#4A170C" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="50%" stopColor="#FCD34D" />
              <stop offset="100%" stopColor="#F59E0B" />
            </>
          )}
        </linearGradient>
      </defs>

      <image
        href="/images/moc-chi-thao-logo.png"
        x="38"
        y="2"
        width="144"
        height="96"
        preserveAspectRatio="xMidYMid meet"
        opacity="1"
        style={{
          filter: darkText
            ? "drop-shadow(0 2px 5px rgba(0, 0, 0, 0.35))"
            : "drop-shadow(0 0 8px rgba(255, 224, 178, 0.35)) drop-shadow(0 2px 6px rgba(0, 0, 0, 0.6))",
        }}
      />

      <text
        fill={darkText ? "#3B1108" : "#FDE68A"}
        stroke={darkText ? "rgba(255, 248, 236, 0.55)" : "rgba(42, 10, 7, 0.65)"}
        strokeWidth="0.8"
        paintOrder="stroke"
        fontSize="19"
        fontWeight="700"
        fontStyle="italic"
        letterSpacing="0.04em"
        style={{
          fontFamily: "var(--font-serif), Georgia, serif",
        }}
      >
        <textPath href={`#${pathId}`} startOffset="50%" textAnchor="middle">
          Mộc Chi Thảo
        </textPath>
      </text>
    </svg>
  );
}
