import { cn } from "@/lib/cn";

export function StatCard({
  label,
  value,
  icon,
  iconClass = "bg-[#2684FF]/10 text-[#2684FF]",
  delta,
  deltaLabel,
  subtitle,
  footer,
  className,
  compact = false,
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-[var(--border)] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-shadow hover:shadow-md",
        compact ? "p-3.5" : "p-5",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p
            className={cn(
              "truncate font-medium tracking-wide text-slate-500 uppercase",
              compact ? "text-[11px]" : "text-xs"
            )}
          >
            {label}
          </p>
          <p
            className={cn(
              "mt-1.5 truncate font-bold tabular-nums text-slate-900",
              compact ? "text-xl" : "mt-2 text-2xl"
            )}
          >
            {value}
          </p>
        </div>
        {icon ? (
          <div
            className={cn(
              "flex shrink-0 items-center justify-center rounded-xl",
              compact ? "size-8" : "size-10",
              iconClass
            )}
          >
            {icon}
          </div>
        ) : null}
      </div>
      {subtitle ? (
        <div className="mt-2 flex items-center gap-2 text-xs">
          <span className="text-slate-500">{subtitle}</span>
        </div>
      ) : null}
      {delta != null ? (
        <div className="mt-2 flex items-center gap-2 text-xs">
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold",
              delta >= 0 ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"
            )}
          >
            {delta >= 0 ? "▲" : "▼"} {Math.abs(delta)}
            {deltaLabel ? ` ${deltaLabel}` : ""}
          </span>
        </div>
      ) : null}
      {footer ? <div className="mt-3 border-t border-slate-100 pt-3">{footer}</div> : null}
    </div>
  );
}

export function DeltaBadge({ value, suffix = "", positiveIsGood = true }) {
  if (value == null) return null;
  const good = positiveIsGood ? value >= 0 : value <= 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-xs font-semibold",
        good ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"
      )}
    >
      {value >= 0 ? "▲" : "▼"} {Math.abs(value)}
      {suffix ? ` ${suffix}` : ""}
    </span>
  );
}