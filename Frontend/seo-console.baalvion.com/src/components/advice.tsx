'use client';

import { useMe } from './me';
import { Button, Notice } from './ui';
import { api } from '@/lib/api';
import { date } from '@/lib/text';
import type { Research } from '@/lib/types';
import { useAction } from '@/lib/useLoad';

export function Advice({ siteId, checkId, research, onSaved }: { siteId: string; checkId: string; research: Research | null; onSaved: () => Promise<unknown> }) {
  const { canWork } = useMe();
  const { busy, error, run } = useAction();
  const saved = research?.[`advice:${checkId}`];
  return (
    <div className="mt-3 space-y-2 border-t border-line pt-3">
      {error && <Notice tone="error">{error}</Notice>}
      {saved && (
        <div className="space-y-2">
          <p className="text-[12px] text-muted">Written by AI on {date(saved.fetchedAt)}. Check it before acting.</p>
          <p className="text-ink">{saved.data.summary}</p>
          <ol className="list-decimal space-y-1 pl-5">{saved.data.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          {saved.data.examples.map((e, i) => <p key={i} className="rounded bg-surface px-3 py-2"><span className="block break-all text-[12px] text-muted">{e.url}</span>{e.suggestion}</p>)}
          <p><strong className="text-ink">Confirm the fix:</strong> {saved.data.verify}</p>
        </div>
      )}
      {canWork && <Button busy={busy} onClick={() => void run(async () => { await api(`/sites/${siteId}/advice`, { method: 'POST', body: { checkId } }); await onSaved(); })}>{saved ? 'Ask AI again (paid)' : 'Ask AI how to fix this (paid)'}</Button>}
    </div>
  );
}
