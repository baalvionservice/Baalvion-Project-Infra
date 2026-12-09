'use client';

import { useWorkspaces } from '@/lib/workspaces';
import { Select } from '@/components/ui';

export function WorkspaceSwitcher() {
  const { workspaces, current, select } = useWorkspaces();
  if (!workspaces || !current) return null;
  return (
    <label className="block">
      <span className="eyebrow mb-1.5 block">Workspace</span>
      <Select aria-label="Workspace" value={current.id} onChange={(e) => select(e.target.value)} className="h-10">
        {workspaces.map((w) => <option key={w.id} value={w.id}>{w.kind === 'personal' ? 'Personal' : w.name}</option>)}
      </Select>
    </label>
  );
}
