'use client';

import { createContext, useCallback, useContext, useEffect } from 'react';
import { api } from './api';
import type { Overview, QueueEntry } from './types';
import { useLoad } from './useLoad';

interface Desk {
  overview: Overview | null;
  approvals: QueueEntry[] | null;
  error: string | null;
  reload: () => Promise<void>;
}

const Context = createContext<Desk | null>(null);

/** The figures and waiting work that the menu and several pages share. Read again on each page change. */
export function DeskProvider({ path, children }: { path: string; children: React.ReactNode }) {
  const overview = useLoad(useCallback(() => api<Overview>('/platform/overview'), []));
  const approvals = useLoad(useCallback(() => api<QueueEntry[]>('/platform/compliance?status=under_review'), []));
  const { reload: reloadOverview } = overview;
  const { reload: reloadApprovals } = approvals;

  const reload = useCallback(async () => {
    await Promise.all([reloadOverview(), reloadApprovals()]);
  }, [reloadOverview, reloadApprovals]);

  useEffect(() => {
    void reload();
  }, [path, reload]);

  const value = { overview: overview.data, approvals: approvals.data, error: overview.error ?? approvals.error, reload };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useDesk(): Desk {
  const value = useContext(Context);
  if (!value) throw new Error('useDesk needs DeskProvider');
  return value;
}
