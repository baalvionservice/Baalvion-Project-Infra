'use client';

import { useState } from 'react';
import { Images } from 'lucide-react';
import { api } from '@/lib/api/client';
import { canWrite, useWorkspaces } from '@/lib/workspaces';
import { useToast } from '@/components/ui';

export function SaveToLibrary({ outputId }: { outputId: string }) {
  const toast = useToast();
  const { current } = useWorkspaces();
  const [busy, setBusy] = useState(false);
  if (!canWrite(current)) return null;
  const save = async () => {
    setBusy(true);
    const r = await api.post(`/workspaces/${current!.id}/files/from-output`, { outputId });
    setBusy(false);
    toast(r.ok ? 'ok' : 'error', r.ok ? `Saved to ${current!.kind === 'personal' ? 'your' : `the ${current!.name}`} library` : r.error.message);
  };
  return <button type="button" onClick={save} disabled={busy} className="focus-ring rounded-md p-2 text-muted hover:bg-surface-2 hover:text-foreground" aria-label="Save to library" title="Save to library"><Images className="h-4 w-4" /></button>;
}
