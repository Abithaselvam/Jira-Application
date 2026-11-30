export const CHART_COLORS = [
  "#2684FF",
  "#8777D9",
  "#36B37E",
  "#FFAB00",
  "#FF5630",
  "#00C7E5",
  "#FF8B00",
  "#6554C0",
  "#4C9AFF",
  "#00875A",
];

export const AXIS_TICK = { fill: "#98A2B3", fontSize: 11, fontWeight: 500 };
export const GRID_STROKE = "#EAECF0";
export const CURSOR = { stroke: "#D0D5DD", strokeDasharray: "4 4" };

export function ChartTooltip({ active, payload, label, formatter, labelFormatter }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-lg">
      {label ? (
        <p className="mb-1.5 text-xs font-semibold text-slate-500">
          {labelFormatter ? labelFormatter(label) : label}
        </p>
      ) : null}
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.dataKey || entry.name} className="flex items-center gap-2">
            <span
              className="size-2.5 rounded-sm"
              style={{ backgroundColor: entry.color || entry.payload?.fill }}
            />
            <span className="text-xs text-slate-500 capitalize">{entry.name}:</span>
            <span className="text-xs font-semibold text-slate-900">
              {formatter ? formatter(entry.value, entry) : entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function tooltipProps(overrides = {}) {
  return {
    content: (props) => <ChartTooltip {...props} {...overrides} />,
    cursor: CURSOR,
  };
}