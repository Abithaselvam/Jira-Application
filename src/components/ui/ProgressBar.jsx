import { cn } from "@/lib/cn";

export function ProgressBar({ value, max = 100, color = null, size = "md", className, showLabel = false }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (Number(value) / Number(max)) * 100)) : 0;
  const sizes = { sm: "h-1.5", md: "h-2", lg: "h-2.5" };
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className={cn("w-full overflow-hidden rounded-full bg-slate-100", sizes[size])}>
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{
            width: `${pct}%`,
            backgroundColor: color || "#2684FF",
            backgroundImage: color ? undefined : "linear-gradient(90deg, #2684FF, #8777D9)",
          }}
        />
      </div>
      {showLabel ? <span className="text-xs font-medium text-slate-500">{Math.round(pct)}%</span> : null}
    </div>
  );
}