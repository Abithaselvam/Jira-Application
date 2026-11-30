"use client";

import { useEffect, useState } from "react";

export function useSyncStatus(intervalMs = 10000) {
  const [status, setStatus] = useState({
    configured: { mongo: false, jira: false, chat: false },
    running: false,
    counts: null,
    lastRunAt: null,
    state: null,
  });
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    let timer;

    async function poll() {
      try {
        const res = await fetch("/api/sync/status", { cache: "no-store" });
        const body = await res.json();
        if (!active) return;
        setStatus(body);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(err.message);
      } finally {
        if (active) {
          timer = setTimeout(poll, intervalMs);
        }
      }
    }

    poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [intervalMs]);

  return { ...status, error };
}