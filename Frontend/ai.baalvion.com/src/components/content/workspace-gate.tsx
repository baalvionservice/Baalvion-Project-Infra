'use client';

import { useEffect, useState } from 'react';
import { useWorkspaces, type Workspace } from '@/lib/workspaces';
import { ErrorState, LoadingState } from '@/components/ui';
import { WorkspaceSwitcher } from '@/components/team/workspace-switcher';

// Content pages belong to one workspace. Rendering is keyed on it, so switching starts clean
// and nothing from one workspace is left on screen in another.
export function WorkspaceGate({ children }: { children: (ws: Workspace) => React.ReactNode }) {
  const { current, error, workspaces, select } = useWorkspaces();
  // A link from a notification names the workspace it belongs to: switch to it once.
  const [asked, setAsked] = useState<string | null | undefined>(undefined);
  useEffect(() => { setAsked(new URLSearchParams(window.location.search).get('ws')); }, []);
  useEffect(() => {
    if (!asked || !workspaces) return;
    if (workspaces.some((w) => w.id === asked)) select(asked);
    setAsked(null);
  }, [asked, workspaces, select]);

  if (error) return <ErrorState message={error} />;
  // Nothing is requested from the wrong workspace while a switch is pending.
  if (!current || asked === undefined || asked) return <LoadingState rows={3} />;
  return (
    <>
      {(workspaces?.length ?? 0) > 1 && <div className="mb-6 max-w-xs"><WorkspaceSwitcher /></div>}
      <div key={current.id}>{children(current)}</div>
    </>
  );
}
