import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

export function Pagination({ page, totalPages, total, pageSize, onPageChange, className }) {
  if (total == null) return null;
  const pages = [];
  const current = page;
  const last = Math.max(1, totalPages);

  const start = Math.max(1, current - 2);
  const end = Math.min(last, start + 4);
  for (let i = start; i <= end; i++) pages.push(i);
  if (start > 1) pages.unshift(1, "…");
  if (end < last) pages.push("…", last);

  const from = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const to = Math.min(current * pageSize, total);

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-between gap-3 sm:flex-row",
        className
      )}
    >
      <p className="text-xs text-slate-500">
        Showing <span className="font-semibold text-slate-700">{formatNumber(from)}</span>–
        <span className="font-semibold text-slate-700">{formatNumber(to)}</span> of{" "}
        <span className="font-semibold text-slate-700">{formatNumber(total)}</span>
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={current <= 1}
          onClick={() => onPageChange?.(current - 1)}
          className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Previous page"
        >
          <ChevronLeft className="size-4" />
        </button>
        {pages.map((p, i) =>
          p === "…" ? (
            <span key={`dots-${i}`} className="px-1 text-sm text-slate-400">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange?.(p)}
              className={cn(
                "inline-flex size-8 items-center justify-center rounded-lg border text-sm font-medium transition-colors",
                p === current
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              )}
            >
              {p}
            </button>
          )
        )}
        <button
          type="button"
          disabled={current >= last}
          onClick={() => onPageChange?.(current + 1)}
          className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Next page"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  );
}