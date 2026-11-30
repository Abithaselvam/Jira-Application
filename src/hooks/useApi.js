"use client";

import { useEffect, useState, useCallback } from "react";

export function useApi(path) {
  const [state, setState] = useState({ key: null, data: null, error: null });
  const [tick, setTick] = useState(0);

  const requestKey = `${path}#${tick}`;
  const refetch = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    fetch(path, { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok) {
          throw new Error(body.error || `Request failed (${res.status})`);
        }
        setState({ key: requestKey, data: body, error: null });
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        if (!active) return;
        setState({ key: requestKey, data: null, error: err.message });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [path, tick, requestKey]);

  const loading = state.key !== requestKey;
  return { data: state.data, loading, error: state.error, refetch };
}