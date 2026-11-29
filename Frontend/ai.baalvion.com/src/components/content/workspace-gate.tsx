'use client';

import { useWorkspaces, type Workspace } from '@/lib/workspaces';
import { ErrorState, LoadingState } from '@/components/ui';
import { WorkspaceSwitcher } from '@/components/team/workspace-switcher';

// Content pages belong to one workspace. Rendering is keyed on it, so switching starts clean
// and nothing from one workspace is left on screen in another.
export function WorkspaceGate({ children }: { children: (ws: Workspace) => React.ReactNode }) {
  const { current, error, workspaces } = useWorkspaces();
  if (error) return <ErrorState message={error} />;
  if (!current) return <LoadingState rows={3} />;
  return (
    <>
      {(workspaces?.length ?? 0) > 1 && <div className="mb-6 max-w-xs"><WorkspaceSwitcher /></div>}
      <div key={current.id}>{children(current)}</div>
    </>
  );
}
