"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { tooltipProps } from "./chartTheme";
import { formatNumber } from "@/lib/format";
import { colorForStatusCategory, colorFromPalette } from "@/lib/constants";

const LEGEND_COLORS = {
  done: "#36B37E",
  indeterminate: "#FFAB00",
  new: "#A5ADBA",
  todo: "#A5ADBA",
  blocked: "#FF5630",
  cancelled: "#6B778C",
};

function donutColor(name) {
  return LEGEND_COLORS[String(name).toLowerCase()] || colorFromPalette(name);
}

export function DonutChart({
  data,
  height = 240,
  centerLabel = "Total",
  centerValue,
  valueKey = "count",
  valueFormatter = formatNumber,
}) {
  if (!data || data.length === 0) return null;
  const total = data.reduce((sum, row) => sum + (Number(row[valueKey]) || 0), 0);

  return (
    <div>
      <div style={{ height }} className="relative w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip
              {...tooltipProps({
                formatter: (value) =>
                  `${valueFormatter(value)} (${total > 0 ? ((value / total) * 100).toFixed(1) : "0.0"}%)`,
              })}
            />
            <Pie
              data={data}
              dataKey={valueKey}
              nameKey="name"
              innerRadius="64%"
              outerRadius="88%"
              paddingAngle={2}
              strokeWidth={0}
            >
              {data.map((row) => (
                <Cell key={row.name} fill={donutColor(row.name)} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="flex max-w-full flex-col items-center gap-1 px-3 text-center">
            <span className="max-w-full truncate text-xl font-bold leading-tight text-slate-900 sm:text-2xl">
              {centerValue != null ? valueFormatter(centerValue) : valueFormatter(total)}
            </span>
            <span className="max-w-full truncate text-xs font-medium text-slate-500">
              {centerLabel}
            </span>
          </div>
        </div>
      </div>
      <Legend data={data} total={total} valueKey={valueKey} valueFormatter={valueFormatter} />
    </div>
  );
}

function Legend({ data, total, valueKey = "count", valueFormatter = formatNumber }) {
  return (
    <ul className="mt-3 space-y-1.5">
      {data.map((row) => {
        const value = Number(row[valueKey]) || 0;
        const pct = total > 0 ? (value / total) * 100 : 0;
        return (
          <li key={row.name} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2 text-slate-600">
              <span
                className="size-2.5 shrink-0 rounded-sm"
                style={{ backgroundColor: donutColor(row.name) }}
              />
              <span className="truncate">{row.name}</span>
            </span>
            <span className="flex shrink-0 items-baseline gap-1.5">
              <span className="font-medium text-slate-900">{valueFormatter(value)}</span>
              <span className="text-xs text-slate-400">{pct.toFixed(1)}%</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}