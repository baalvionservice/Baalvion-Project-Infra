'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, qs } from '@/lib/api/client';
import { ACTIVE_STATUSES, type Category, type Job } from '@/lib/types';

// Loads recent jobs and keeps the unfinished ones fresh. Polling backs off once a job has been
// running a while, since video renders take minutes.
export function useJobs(category: Category | null, enabled: boolean) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    if (!enabled) { setLoading(false); return; }
    const r = await api.get<{ items: Job[] }>(`/generations${qs({ category: category ?? undefined, limit: 30 })}`);
    if (r.ok) { setJobs(r.data.items); setError(null); } else if (r.error.status !== 401) setError(r.error.message);
    setLoading(false);
  }, [category, enabled]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const active = jobs.filter((j) => ACTIVE_STATUSES.includes(j.status));
    if (!active.length) return;
    const oldest = Math.min(...active.map((j) => new Date(j.createdAt).getTime()));
    const delay = Date.now() - oldest > 60_000 ? 6000 : 2500;
    timer.current = setTimeout(async () => {
      const fresh = await Promise.all(active.map((j) => api.get<Job>(`/generations/${j.id}`)));
      setJobs((list) => list.map((j) => {
        const i = active.findIndex((a) => a.id === j.id);
        const r = i >= 0 ? fresh[i] : null;
        return r && r.ok ? r.data : j;
      }));
    }, delay);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [jobs]);

  const prepend = useCallback((job: Job) => setJobs((list) => [job, ...list.filter((j) => j.id !== job.id)]), []);
  const replace = useCallback((job: Job) => setJobs((list) => list.map((j) => (j.id === job.id ? job : j))), []);
  const removeOutput = useCallback((outputId: string) => setJobs((list) => list.map((j) => ({ ...j, outputs: j.outputs.filter((o) => o.id !== outputId) }))), []);

  return { jobs, loading, error, reload: load, prepend, replace, removeOutput };
}
