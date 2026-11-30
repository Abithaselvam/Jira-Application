"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, CheckCircle2, AlertTriangle, Loader2, Bell } from "lucide-react";
import { useSyncStatus } from "@/hooks/useSyncStatus";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/cn";

export function useSyncCompleteEvent(callback) {
  const callbackRef = useRef(callback);
  useEffect(() => {
    callbackRef.current = callback;
  });
  useEffect(() => {
    const handler = () => callbackRef.current?.();
    window.addEventListener("jira:synced", handler);
    return () => window.removeEventListener("jira:synced", handler);
  }, []);
}

export function SyncBar({ onSynced, compact = false }) {
  const status = useSyncStatus(5000);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState(null);
  const [reminder, setReminder] = useState(null);
  const pollTimer = useRef(null);

  const running = status.running || syncing;

  const cleanupPoll = useCallback(() => {
    if (pollTimer.current) {
      clearTimeout(pollTimer.current);
      pollTimer.current = null;
    }
  }, []);

  useEffect(() => cleanupPoll, [cleanupPoll]);

  const waitForCompletion = useCallback(() => {
    let waited = 0;
    const check = async () => {
      waited += 3000;
      try {
        const res = await fetch("/api/sync/status", { cache: "no-store" });
        const body = await res.json();
        if (!body.running) {
          setSyncing(false);
          window.dispatchEvent(new CustomEvent("jira:synced"));
          onSynced?.();
          return;
        }
      } catch {
        /* keep polling */
      }
      if (waited < 5 * 60 * 1000) {
        pollTimer.current = setTimeout(check, 3000);
      } else {
        setSyncing(false);
        window.dispatchEvent(new CustomEvent("jira:synced"));
        onSynced?.();
      }
    };
    check();
  }, [onSynced]);

  const triggerSync = useCallback(
    async (full = false) => {
      if (running) return;
      cleanupPoll();
      setSyncing(true);
      setSyncError(null);
      try {
        const res = await fetch("/api/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ incremental: !full, types: ["projects", "users", "issues"] }),
        });
        const body = await res.json();
        if (!res.ok) {
          throw new Error(body.error || body.message || "Sync failed");
        }
        waitForCompletion();
      } catch (err) {
        setSyncError(err.message);
        setSyncing(false);
      }
    },
    [running, cleanupPoll, waitForCompletion]
  );

  const sendReminder = useCallback(async () => {
    setReminder({ sending: true });
    try {
      const res = await fetch("/api/reminders/due-today", { method: "POST" });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || body.message || "Reminder failed");
      }
      setReminder({
        message: body.count > 0 ? `Reminder sent · ${body.count} due today` : "No tickets due today",
      });
    } catch (err) {
      setReminder({ error: err.message });
    }
  }, []);

  const configured = status.configured?.mongo && status.configured?.jira;
  const remindersEnabled = configured && status.configured?.chat;

  if (!configured) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <AlertTriangle className="size-4 shrink-0" />
        <span>
          Configure Jira &amp; MongoDB in <code className="rounded bg-amber-100 px-1">.env</code>
        </span>
      </div>
    );
  }

  return (
    <div className={cn("flex items-center gap-2", compact && "flex-col items-stretch")}>
      <div className="flex items-center gap-2 text-xs text-slate-500">
        {running ? (
          <>
            <Loader2 className="size-3.5 animate-spin text-[#2684FF]" />
            <span>Syncing…</span>
          </>
        ) : status.error ? (
          <>
            <AlertTriangle className="size-3.5 text-red-500" />
            <span className="max-w-64 truncate text-red-600" title={status.error}>
              Sync failed: {status.error}
            </span>
          </>
        ) : (
          <>
            <CheckCircle2 className="size-3.5 text-emerald-500" />
            <span>Synced {formatRelative(status.lastRunAt)}</span>
          </>
        )}
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={running}
          onClick={() => triggerSync(false)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          title="Run incremental sync"
        >
          <RefreshCw className={cn("size-3.5", running && "animate-spin")} />
          Sync now
        </button>
        <button
          type="button"
          disabled={running}
          onClick={() => triggerSync(true)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          title="Full re-sync of all issues"
        >
          Full sync
        </button>
        {remindersEnabled ? (
          <button
            type="button"
            disabled={reminder?.sending}
            onClick={sendReminder}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            title="Send the 'tickets due today' report to Google Chat"
          >
            {reminder?.sending ? <Loader2 className="size-3.5 animate-spin" /> : <Bell className="size-3.5" />}
            Send reminder
          </button>
        ) : null}
      </div>
      {syncError ? <span className="text-xs text-red-600">{syncError}</span> : null}
      {reminder?.error ? <span className="text-xs text-red-600">{reminder.error}</span> : null}
      {!reminder?.error && reminder?.message ? (
        <span className="text-xs text-emerald-600">{reminder.message}</span>
      ) : null}
    </div>
  );
}