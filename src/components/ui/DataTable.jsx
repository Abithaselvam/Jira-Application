"use client";

import { useMemo, useState } from "react";
import { ArrowUpDown } from "lucide-react";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState } from "@/components/ui/Feedback";
import { cn } from "@/lib/cn";

const ACCENTS = {
  green: {
    table: "divide-y divide-emerald-100",
    row: "hover:bg-emerald-50/60",
    th: "text-emerald-700",
    activeSort: "text-emerald-600",
  },
  pink: {
    table: "divide-y divide-pink-100",
    row: "hover:bg-pink-50/60",
    th: "text-pink-700",
    activeSort: "text-pink-600",
  },
  none: {
    table: "divide-y divide-slate-100",
    row: "hover:bg-slate-50/60",
    th: "text-slate-500",
    activeSort: "text-[#2684FF]",
  },
};

export function DataTable({
  data = [],
  columns = [],
  pageSize = 10,
  accent = "none",
  emptyTitle = "No rows",
  emptyDescription,
  getRowKey,
}) {
  const [sortBy, setSortBy] = useState(null);
  const [sortDir, setSortDir] = useState("desc");
  const [page, setPage] = useState(1);

  const accentClasses = ACCENTS[accent] || ACCENTS.none;

  const sorted = useMemo(() => {
    if (!sortBy) return data;
    const col = columns.find((c) => c.key === sortBy);
    const getVal = col?.sortValue || ((row) => row[sortBy]);
    const copy = [...data];
    copy.sort((a, b) => {
      const av = getVal(a);
      const bv = getVal(b);
      if (typeof av === "number" && typeof bv === "number") {
        return sortDir === "asc" ? av - bv : bv - av;
      }
      return sortDir === "asc"
        ? String(av ?? "").localeCompare(String(bv ?? ""))
        : String(bv ?? "").localeCompare(String(av ?? ""));
    });
    return copy;
  }, [data, sortBy, sortDir, columns]);

  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, totalPages);
  const startIdx = (current - 1) * pageSize;
  const pageRows = sorted.slice(startIdx, startIdx + pageSize);

  function toggleSort(key) {
    if (sortBy === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(key);
      setSortDir("desc");
    }
  }

  if (total === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div>
      <div className="overflow-x-auto">
        <table className={cn("w-full min-w-[520px] border-collapse text-sm", accentClasses.table)}>
          <thead>
            <tr className="bg-slate-50/70 text-left">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    "px-4 py-2.5 text-xs font-semibold uppercase tracking-wide",
                    col.align === "right" ? "text-right" : "text-left",
                    accentClasses.th
                  )}
                >
                  {col.sortable ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(col.key)}
                      className={cn(
                        "inline-flex items-center gap-1 transition-colors hover:opacity-80",
                        col.align === "right" && "flex-row-reverse",
                        sortBy === col.key && accentClasses.activeSort
                      )}
                    >
                      {col.label}
                      <ArrowUpDown className={cn("size-3.5", sortBy === col.key ? "opacity-100" : "opacity-40")} />
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row, i) => (
              <tr key={getRowKey ? getRowKey(row) : i} className={cn("transition-colors", accentClasses.row)}>
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      "px-4 py-2.5 text-slate-700",
                      col.align === "right" ? "text-right" : "text-left",
                      col.cellClassName
                    )}
                  >
                    {col.render ? col.render(row) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {total > pageSize ? (
        <div className="border-t border-slate-100 px-4 py-3">
          <Pagination
            page={current}
            totalPages={totalPages}
            total={total}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      ) : null}
    </div>
  );
}
