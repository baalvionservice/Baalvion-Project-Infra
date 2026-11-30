'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api/client';
import { useIdentity } from '@/lib/auth/identity';

export type WorkspaceRole = 'owner' | 'admin' | 'editor' | 'viewer';
export interface Workspace {
  id: string; name: string; kind: 'personal' | 'team'; role: WorkspaceRole; timezone: string;
  monthlyCreditCap: number | null; myMonthlyCreditLimit: number | null; createdAt: string;
}

interface State {
  workspaces: Workspace[] | null;
  current: Workspace | null;
  error: string | null;
  select: (id: string) => void;
  reload: () => Promise<void>;
}

const Ctx = createContext<State | null>(null);
const KEY = 'bv_ai_workspace';

export const canWrite = (w: Workspace | null) => Boolean(w && w.role !== 'viewer');
export const canManage = (w: Workspace | null) => Boolean(w && (w.role === 'owner' || w.role === 'admin'));

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { status } = useIdentity();
  const [loaded, setWorkspaces] = useState<Workspace[] | null>(null);
  // Nothing from an earlier session is shown once signed out.
  const workspaces = status === 'signed-in' ? loaded : null;
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const r = await api.get<Workspace[]>('/workspaces');
    if (r.ok) { setWorkspaces(r.data); setError(null); } else setError(r.error.message);
  }, []);

  useEffect(() => {
    if (status !== 'signed-in') return;
    try { setSelected(localStorage.getItem(KEY)); } catch { /* private mode: the personal workspace is used */ }
    void reload();
  }, [status, reload]);

  const select = useCallback((id: string) => {
    setSelected(id);
    try { localStorage.setItem(KEY, id); } catch { /* not remembered */ }
  }, []);

  // A stored team the person has since left falls back to their personal workspace.
  const current = useMemo(() => workspaces?.find((w) => w.id === selected) ?? workspaces?.find((w) => w.kind === 'personal') ?? null, [workspaces, selected]);
  const value = useMemo(() => ({ workspaces, current, error, select, reload }), [workspaces, current, error, select, reload]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWorkspaces() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useWorkspaces outside WorkspaceProvider');
  return v;
}
