"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AXIS_TICK, GRID_STROKE, tooltipProps } from "./chartTheme";
import { formatNumber } from "@/lib/format";

export function AreaTrend({ data, series = [], height = 260 }) {
  if (!data || data.length === 0) return null;
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={0.22} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid stroke={GRID_STROKE} vertical={false} />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            tick={AXIS_TICK}
            minTickGap={28}
            tickFormatter={(value) => {
              const [, m, d] = value.split("-");
              return `${Number(m)}/${Number(d)}`;
            }}
          />
          <YAxis tickLine={false} axisLine={false} tick={AXIS_TICK} allowDecimals={false} />
          <Tooltip
            {...tooltipProps({ formatter: (value) => formatNumber(value) })}
            cursor={{ stroke: "#D0D5DD", strokeDasharray: "4 4" }}
          />
          {series.map((s) => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={s.color}
              strokeWidth={2.5}
              fill={`url(#grad-${s.key})`}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 0 }}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}