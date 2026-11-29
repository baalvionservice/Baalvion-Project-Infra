'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api/client';

export function useAdmin<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await api.get<T>(`/admin${path}`);
    if (r.ok) { setData(r.data); setError(null); } else setError(r.error.status === 403 ? 'Your role does not include this section.' : r.error.message);
  }, [path]);
  useEffect(() => { void load(); }, [load]);
  return { data, error, reload: load };
}
