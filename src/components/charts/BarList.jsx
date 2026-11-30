import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { colorFromPalette } from "@/lib/constants";
import { Avatar } from "@/components/ui/Avatar";

export function BarList({
  data,
  valueKey = "count",
  nameKey = "name",
  avatarKey = null,
  colorKey = null,
  valueFormatter = formatNumber,
  max = null,
  showPercentage = false,
  className,
}) {
  if (!data || data.length === 0) return null;
  const maxValue = max ?? Math.max(...data.map((row) => Number(row[valueKey]) || 0));
  const total = data.reduce((sum, row) => sum + (Number(row[valueKey]) || 0), 0);

  return (
    <ul className={cn("space-y-3", className)}>
      {data.map((row, index) => {
        const value = Number(row[valueKey]) || 0;
        const pct = maxValue > 0 ? (value / maxValue) * 100 : 0;
        const color = colorKey
          ? row[colorKey]
          : colorFromPalette(String(row[nameKey]) || String(index));
        return (
          <li key={row[nameKey] || index}>
            <div className="mb-1 flex items-center justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                {avatarKey && row[avatarKey] ? (
                  <Avatar src={row[avatarKey]} name={row[nameKey]} size="xs" />
                ) : null}
                <span className="truncate text-slate-700">{row[nameKey]}</span>
              </span>
              <span className="flex shrink-0 items-baseline gap-2">
                {showPercentage ? (
                  <span className="text-xs text-slate-400">
                    {total > 0 ? Math.round((value / total) * 100) : 0}%
                  </span>
                ) : null}
                <span className="font-medium text-slate-900">
                  {valueFormatter(value, row)}
                </span>
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${pct}%`,
                  backgroundColor: color,
                  backgroundImage:
                    index === 0
                      ? "linear-gradient(90deg, #2684FF, #8777D9)"
                      : undefined,
                }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}