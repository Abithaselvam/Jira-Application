"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AXIS_TICK, GRID_STROKE, tooltipProps } from "./chartTheme";
import { formatNumber } from "@/lib/format";

function SeriesLegend({ series }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
      {series.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <span className="size-2.5 rounded-sm" style={{ backgroundColor: s.color }} />
          {s.name}
        </span>
      ))}
    </div>
  );
}

export function GroupedBars({
  data,
  series = [],
  nameKey = "name",
  height = 280,
  valueFormatter,
  labelFormatter,
  valueTickFormatter,
  categoryWidth = 96,
  unit,
  showLegend = true,
}) {
  if (!data || data.length === 0) return null;

  return (
    <div className="w-full">
      {showLegend ? <SeriesLegend series={series} /> : null}
      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid stroke={GRID_STROKE} vertical={false} />
            <XAxis
              dataKey={nameKey}
              tickLine={false}
              axisLine={false}
              tick={AXIS_TICK}
              tickFormatter={labelFormatter}
              interval={0}
              angle={data.length > 6 ? -18 : 0}
              height={data.length > 6 ? 48 : 30}
              textAnchor={data.length > 6 ? "end" : "middle"}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={AXIS_TICK}
              tickFormatter={valueTickFormatter}
              allowDecimals={false}
              label={
                unit
                  ? { value: unit, position: "insideTopLeft", offset: 8, style: { fill: "#98A2B3", fontSize: 11 } }
                  : undefined
              }
            />
            <Tooltip
              {...tooltipProps({
                formatter: (value) => (valueFormatter ? valueFormatter(value) : formatNumber(value)),
              })}
              cursor={{ fill: "rgba(16,24,40,0.04)" }}
            />
            {series.map((s) => (
              <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={26} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}