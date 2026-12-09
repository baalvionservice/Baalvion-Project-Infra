'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** Runs `load` on mount and whenever it changes. Pass a function wrapped in useCallback. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const ticket = ++latest.current;
    try {
      const result = await load();
      // A slower, older request must not overwrite a newer answer.
      if (ticket !== latest.current) return;
      setData(result);
      setError(null);
    } catch (err) {
      if (ticket === latest.current) setError((err as Error).message);
    }
  }, [load]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, reload };
}

/** Wraps a button action: one at a time, with its failure kept for display. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);

  const run = useCallback(async (action: () => Promise<unknown>) => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);

  return { busy, error, run };
}
