"use client";

import { useEffect, useState } from "react";
import { todayVn } from "../range";

/** Ngày hôm nay (giờ VN), tự đổi khi trang được mở qua ngày mới. */
export function useToday(): string {
  const [today, setToday] = useState(todayVn);
  useEffect(() => {
    const check = () => setToday(todayVn());
    const timer = window.setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return today;
}
