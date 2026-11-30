"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { SyncBar } from "./SyncBar";
import { UserMenu } from "./UserMenu";
import { cn } from "@/lib/cn";

export function AppShell({ children, onSynced, user }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex min-h-screen">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          data-app-chrome
          className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/80 px-4 backdrop-blur-md sm:px-6"
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="size-5" />
            </button>
            <div className="hidden items-center gap-2 text-sm text-slate-500 sm:flex">
              <span className="font-medium text-slate-400">Jira Analytics</span>
            </div>
          </div>
          <div className={cn("flex items-center gap-3")}>
            <SyncBar onSynced={onSynced} />
            <UserMenu user={user} />
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>

        <footer data-app-chrome className="border-t border-slate-200 px-6 py-4">
          <p className="text-xs text-slate-400">
            Jira Analytics — data cached in MongoDB from your Jira Cloud workspace.
          </p>
        </footer>
      </div>
    </div>
  );
}