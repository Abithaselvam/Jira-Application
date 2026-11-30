"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AXIS_TICK, GRID_STROKE, tooltipProps, CHART_COLORS } from "./chartTheme";
import { formatNumber } from "@/lib/format";

export function VerticalBars({
  data,
  dataKey = "count",
  nameKey = "name",
  color = "#2684FF",
  height = 240,
  colors,
  horizontal = false,
  valueFormatter,
  labelFormatter,
  valueTickFormatter,
  categoryWidth = 96,
  unit,
  dataLabelFormatter,
  onBarClick,
}) {
  if (!data || data.length === 0) return null;

  const rightMargin = horizontal && dataLabelFormatter ? 44 : 8;

  // Recharts passes (payload, index) for a Bar click; resolve the entry from
  // the index so the caller always receives the original data object.
  const handleBarClick = (payload, index) => {
    if (typeof onBarClick !== "function") return;
    const entry =
      Number.isInteger(index) && data[index] != null ? data[index] : payload;
    onBarClick(entry, index);
  };

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout={horizontal ? "vertical" : "horizontal"}
          margin={{ top: 8, right: rightMargin, bottom: 0, left: horizontal ? 12 : -12 }}
        >
          <CartesianGrid stroke={GRID_STROKE} vertical={!horizontal} horizontal={horizontal} />
          {horizontal ? (
            <>
              <XAxis
                type="number"
                tickLine={false}
                axisLine={false}
                tick={AXIS_TICK}
                tickFormatter={valueTickFormatter}
                label={
                  unit
                    ? { value: unit, position: "insideBottom", offset: -6, style: { fill: "#98A2B3", fontSize: 11 } }
                    : undefined
                }
              />
              <YAxis
                type="category"
                dataKey={nameKey}
                tickLine={false}
                axisLine={false}
                tick={AXIS_TICK}
                tickFormatter={labelFormatter}
                width={categoryWidth}
              />
            </>
          ) : (
            <>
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
            </>
          )}
          <Tooltip
            {...tooltipProps({
              formatter: (value) => (valueFormatter ? valueFormatter(value) : formatNumber(value)),
            })}
            cursor={{
              fill: "rgba(16,24,40,0.04)",
              ...(onBarClick ? { style: { cursor: "pointer" } } : null),
            }}
          />
          <Bar
            dataKey={dataKey}
            radius={horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]}
            maxBarSize={48}
            {...(onBarClick ? { onClick: handleBarClick } : null)}
          >
            {data.map((entry, index) => (
              <Cell key={index} fill={colors?.[index] || color} />
            ))}
            {dataLabelFormatter ? (
              <LabelList
                dataKey={dataKey}
                position={horizontal ? "right" : "top"}
                formatter={(value) => dataLabelFormatter(value)}
                className="fill-slate-500"
                fontSize={11}
                fontWeight={600}
              />
            ) : null}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}