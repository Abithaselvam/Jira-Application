import { cn } from "@/lib/cn";
import { colorFromPalette } from "@/lib/constants";

export function StatusBadge({ name, color, category, className }) {
  const resolvedColor = color || categoryColor(category, name);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        className
      )}
      style={{
        color: resolvedColor,
        backgroundColor: `${resolvedColor}1a`,
        border: `1px solid ${resolvedColor}33`,
      }}
    >
      <span className="size-1.5 rounded-full" style={{ backgroundColor: resolvedColor }} />
      {name || "—"}
    </span>
  );
}

function categoryColor(category, name) {
  const map = {
    done: "#36B37E",
    "in progress": "#2684FF",
    indeterminate: "#FFAB00",
    new: "#A5ADBA",
    todo: "#A5ADBA",
    blocked: "#FF5630",
    cancelled: "#6B778C",
  };
  if (category && map[String(category).toLowerCase()]) {
    return map[String(category).toLowerCase()];
  }
  return colorFromPalette(name || "status");
}

export function Pill({ children, className }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700",
        className
      )}
    >
      {children}
    </span>
  );
}