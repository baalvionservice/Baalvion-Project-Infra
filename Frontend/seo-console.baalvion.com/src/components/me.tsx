'use client';

import { createContext, useContext } from 'react';
import type { Me } from '@/lib/types';

export const MeContext = createContext<Me | null>(null);

export function useMe() {
  const me = useContext(MeContext);
  if (!me) throw new Error('useMe needs MeContext');
  return { ...me, isAdmin: me.role === 'admin', canWork: me.role === 'admin' || me.role === 'member', isCompany: me.workspace?.internal === true };
}
