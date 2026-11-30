import { cn } from "@/lib/cn";

export function Select({
  label,
  options = [],
  value,
  onChange,
  placeholder = "All",
  allowClear = true,
  className,
}) {
  return (
    <label className={cn("flex flex-col gap-1", className)}>
      {label ? <span className="text-xs font-medium text-slate-500">{label}</span> : null}
      <select
        value={value || ""}
        onChange={(e) => onChange?.(e.target.value)}
        className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-sm transition-colors focus:border-[#2684FF] focus:outline-none focus:ring-2 focus:ring-[#2684FF]/20"
      >
        <option value="">{placeholder}</option>
        {options.map((opt) => {
          const isOptGroup = opt.group;
          if (isOptGroup) return null;
          return (
            <option key={opt.value} value={opt.value}>
              {opt.label}
              {opt.count != null ? ` (${opt.count})` : ""}
            </option>
          );
        })}
      </select>
    </label>
  );
}