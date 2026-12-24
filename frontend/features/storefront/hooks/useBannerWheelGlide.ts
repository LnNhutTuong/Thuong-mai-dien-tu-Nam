"use client";

import { useEffect, useRef } from "react";

export function useBannerWheelGlide(targetId: string) {
  const autoScrollingRef = useRef(false);

  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (autoScrollingRef.current) return;
      if (window.scrollY < 40 && e.deltaY > 12) {
        const target = document.getElementById(targetId);
        if (!target) return;
        e.preventDefault();
        autoScrollingRef.current = true;
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        setTimeout(() => {
          autoScrollingRef.current = false;
        }, 700);
      }
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => window.removeEventListener("wheel", onWheel);
  }, [targetId]);
}
