"use client";

interface BrandLogoProps {
  className?: string;
  darkText?: boolean;
}

export function BrandLogo({ className = "h-[72px] w-auto", darkText = true }: BrandLogoProps) {
  return (
    <img
      src="/images/moc-chi-thao-logo.png"
      alt="Mộc Chi Thảo"
      className={`${className} aspect-square rounded-full object-contain select-none transition-transform duration-200`}
      style={{
        filter: darkText
          ? "drop-shadow(0 2px 6px rgba(0, 0, 0, 0.35))"
          : "drop-shadow(0 2px 8px rgba(0, 0, 0, 0.55))",
      }}
    />
  );
}
