"use client";

import { LogOut } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { signOutAction } from "@/app/actions/auth";

export function UserMenu({ user }) {
  if (!user) return null;
  const name = user.name || user.email || "User";

  return (
    <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
      <Avatar src={user.image} name={name} size="sm" />
      <div className="hidden leading-tight md:block">
        <p className="max-w-40 truncate text-xs font-medium text-slate-700">{name}</p>
        <p className="max-w-40 truncate text-[11px] text-slate-400">{user.email}</p>
      </div>
      <form action={signOutAction}>
        <button
          type="submit"
          title="Sign out"
          className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-red-600"
        >
          <LogOut className="size-4" />
        </button>
      </form>
    </div>
  );
}