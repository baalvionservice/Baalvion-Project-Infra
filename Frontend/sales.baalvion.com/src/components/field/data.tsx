'use client';

import { createContext, useCallback, useContext, useEffect } from 'react';
import { api } from '@/lib/api';
import type { Customer, Me, SalesOptions, SalesTeam } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

interface FieldData {
  me: Me;
  options: SalesOptions;
  customers: Customer[];
  /** Empty unless the signed-in person is platform staff, who may hand businesses over. */
  team: SalesTeam['people'];
  reload: () => Promise<void>;
}

const Context = createContext<FieldData | null>(null);

export function useField(): FieldData {
  const value = useContext(Context);
  if (!value) throw new Error('useField needs FieldProvider');
  return value;
}

/** Loads the salesperson's list once for all their screens, and reads it again on each page change. */
export function FieldProvider({ me, path, fallback, children }: {
  me: Me;
  path: string;
  fallback: (error: string | null) => React.ReactNode;
  children: (data: FieldData) => React.ReactNode;
}) {
  const options = useLoad(useCallback(() => api<SalesOptions>('/sales/options'), []));
  const list = useLoad(useCallback(() => api<Customer[]>('/sales/customers'), []));
  const team = useLoad(useCallback(async () => (me.isOperator ? (await api<SalesTeam>('/platform/sales')).people : []), [me.isOperator]));
  const { reload } = list;

  useEffect(() => {
    void reload();
  }, [path, reload]);

  const error = options.error ?? list.error ?? team.error;
  if (error || !options.data || !list.data || !team.data) return fallback(error);

  const value = { me, options: options.data, customers: list.data, team: team.data, reload };
  return <Context.Provider value={value}>{children(value)}</Context.Provider>;
}
