"use client";

import { useId, useMemo } from "react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { ANIMATION_MS } from "./theme";

/** Đường tích lũy nhỏ trong ô số liệu; chỉ để nhìn dáng, số chính xác nằm ở biểu đồ bên dưới. */
export function Sparkline({ values, color }: { values: readonly number[]; color: string }) {
  const gradient = `s${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const data = useMemo(() => values.map((value, index) => ({ index, value })), [values]);
  if (values.length < 2 || !values.some((v) => v > 0)) return null;
  return (
    <div aria-hidden>
      <ResponsiveContainer width="100%" height={34}>
        <AreaChart data={data} margin={{ top: 3, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={1.5}
            fill={`url(#${gradient})`}
            dot={false}
            activeDot={false}
            animationDuration={ANIMATION_MS}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
