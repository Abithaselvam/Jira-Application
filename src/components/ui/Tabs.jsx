"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export function Tabs({ items = [], activeKey, onChange, className }) {
  return (
    <div className={cn("flex items-center gap-1 overflow-x-auto", className)}>
      {items.map((item) => {
        const active = activeKey === item.key;
        const content = (
          <button
            type="button"
            onClick={() => onChange?.(item.key)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              active
                ? "bg-slate-900 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            )}
          >
            {item.label}
            {item.count != null ? (
              <span
                className={cn(
                  "rounded-md px-1.5 py-0.5 text-xs font-semibold",
                  active ? "bg-white/15 text-white" : "bg-slate-100 text-slate-500"
                )}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        );
        return item.href ? (
          <Link key={item.key} href={item.href} className="contents">
            {content}
          </Link>
        ) : (
          <span key={item.key}>{content}</span>
        );
      })}
    </div>
  );
}