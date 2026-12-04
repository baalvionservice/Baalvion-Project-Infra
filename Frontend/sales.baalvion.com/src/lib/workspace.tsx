'use client';

import { createContext, useContext } from 'react';
import type { Workspace } from './types';

interface Current {
  workspace: Workspace;
  base: string;
  path: string;
  canManage: boolean;
  reload: () => Promise<void>;
}

export const WorkspaceContext = createContext<Current | null>(null);

export function useWorkspace(): Current {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error('useWorkspace needs a workspace page');
  return value;
}
