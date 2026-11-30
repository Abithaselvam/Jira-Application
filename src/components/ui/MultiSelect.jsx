"use client";

import { useState, useRef, useEffect } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/ui/Avatar";

export function MultiSelect({
  label,
  options = [],
  value = [],
  onChange,
  placeholder = "All",
  avatarKey = null,
  className,
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    function onDocClick(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const selected = options.filter((o) => value.includes(o.value));
  const toggle = (optValue) => {
    const next = value.includes(optValue)
      ? value.filter((v) => v !== optValue)
      : [...value, optValue];
    onChange?.(next);
  };

  return (
    <div ref={rootRef} className={cn("relative flex flex-col gap-1", className)}>
      {label ? <span className="text-xs font-medium text-slate-500">{label}</span> : null}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setOpen((o) => !o);
          }
        }}
        className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-left text-sm text-slate-700 shadow-sm transition-colors focus:border-[#2684FF] focus:outline-none focus:ring-2 focus:ring-[#2684FF]/20"
      >
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          {selected.length === 0 ? (
            <span className="text-slate-400">{placeholder}</span>
          ) : (
            selected.map((opt) => (
              <span
                key={opt.value}
                className="inline-flex items-center gap-1 rounded-md bg-[#2684FF]/10 px-1.5 py-0.5 text-xs font-medium text-[#0065CC]"
              >
                {avatarKey && opt[avatarKey] ? (
                  <Avatar src={opt[avatarKey]} name={opt.label} size="xs" />
                ) : null}
                {opt.label}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle(opt.value);
                  }}
                  className="cursor-pointer text-[#0065CC]/60 hover:text-[#0065CC]"
                  aria-label={`Remove ${opt.label}`}
                >
                  <X className="size-3" />
                </button>
              </span>
            ))
          )}
        </span>
        <ChevronDown
          className={cn("size-4 shrink-0 text-slate-400 transition-transform", open && "rotate-180")}
        />
      </div>

      {open ? (
        <div
          data-testid="multiselect-list"
          className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
        >
          {options.length === 0 ? (
            <div className="px-3 py-2 text-xs text-slate-400">No options</div>
          ) : (
            options.map((opt) => {
              const active = value.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggle(opt.value)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
                    active ? "bg-[#2684FF]/10 text-[#0065CC]" : "text-slate-700 hover:bg-slate-50"
                  )}
                >
                  <span
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded border",
                      active ? "border-[#2684FF] bg-[#2684FF] text-white" : "border-slate-300 bg-white"
                    )}
                  >
                    {active ? <Check className="size-3" /> : null}
                  </span>
                  {avatarKey && opt[avatarKey] ? (
                    <Avatar src={opt[avatarKey]} name={opt.label} size="xs" />
                  ) : null}
                  <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                  {opt.count != null ? (
                    <span className="shrink-0 text-xs text-slate-400">{opt.count}</span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}
