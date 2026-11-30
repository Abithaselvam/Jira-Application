"use client";

import { ChartNoAxesCombined, ShieldAlert } from "lucide-react";
import { googleSignIn } from "@/app/actions/auth";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.57 5.57 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29A7.18 7.18 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
      />
    </svg>
  );
}

export function SignInCard({ error = "", callbackUrl = "/" }) {
  const denied = error === "AccessDenied";

  return (
    <div className="w-full max-w-sm">
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 shadow-2xl backdrop-blur">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2684FF] to-[#8777D9] shadow-lg shadow-[#2684FF]/30">
            <ChartNoAxesCombined className="size-6 text-white" />
          </span>
          <h1 className="mt-4 text-lg font-bold tracking-tight text-white">
            Jira<span className="text-[#5E9EFF]"> Analytics</span>
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Sign in with your Elephant in the Boardroom Google account
          </p>
        </div>

        {denied ? (
          <div className="mb-5 flex items-start gap-2 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2.5 text-xs text-red-300">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" />
            <span>
              This Google account is not authorized. Please sign in with an email
              ending in one of the elephantintheboardroom domains.
            </span>
          </div>
        ) : null}

        <form action={googleSignIn} className="space-y-3">
          <input type="hidden" name="callbackUrl" value={callbackUrl} />
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-3 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow transition-colors hover:bg-slate-100"
          >
            <GoogleIcon />
            Sign in with Google
          </button>
        </form>

        <p className="mt-5 text-center text-[11px] leading-relaxed text-slate-500">
          Access is restricted to Elephant in the Boardroom employees.
        </p>
      </div>
    </div>
  );
}