"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, FolderKanban, Ticket, Users, X, ChartNoAxesCombined, HeartPulse, ClipboardList } from "lucide-react";
import { cn } from "@/lib/cn";

const NAV_ITEMS = [
  { key: "overview", label: "Overview", href: "/", icon: LayoutDashboard },
  { key: "projects", label: "Projects", href: "/projects", icon: FolderKanban },
  { key: "project-health", label: "Project Health", href: "/project-health", icon: HeartPulse },
  { key: "tickets", label: "Tickets", href: "/tickets", icon: Ticket },
  { key: "people", label: "People", href: "/people", icon: Users },
  { key: "reports", label: "Performance Reports", href: "/reports", icon: ClipboardList },
];

export function Sidebar({ open, onClose }) {
  const pathname = usePathname();

  function isActive(item) {
    if (item.href === "/") return pathname === "/";
    return pathname.startsWith(item.href);
  }

  return (
    <>
      {open ? (
        <div
          className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      ) : null}

      <aside
        data-sidebar
        data-app-chrome
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-white/10 bg-slate-950 text-white transition-transform duration-200 lg:static lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-16 items-center justify-between gap-3 border-b border-white/10 px-5">
          <Link href="/" className="flex items-center gap-2.5" onClick={onClose}>
            <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#2684FF] to-[#8777D9] shadow-lg shadow-[#2684FF]/25">
              <ChartNoAxesCombined className="size-5 text-white" />
            </span>
            <span className="text-[15px] font-bold tracking-tight">
              Jira<span className="text-[#5E9EFF]"> Analytics</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close menu"
          >
            <X className="size-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item);
            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={onClose}
                className={cn(
                  "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150",
                  active
                    ? "bg-gradient-to-r from-[#2684FF]/20 to-[#8777D9]/10 text-white ring-1 ring-[#2684FF]/30"
                    : "text-slate-400 hover:bg-white/5 hover:text-white"
                )}
              >
                <Icon className={cn("size-[18px]", active ? "text-[#5E9EFF]" : "text-slate-500 group-hover:text-slate-300")} />
                {item.label}
                {active ? <span className="ml-auto size-1.5 rounded-full bg-[#5E9EFF]" /> : null}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Powered by</p>
          <p className="mt-0.5 text-xs text-slate-400">Abitha s</p>
        </div>
      </aside>
    </>
  );
}