'use client';

import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { Ask } from '@/components/knowledge/ask';
import { Editor, OUTLINES, type Draft as Written, type Fields } from '@/components/knowledge/editor';
import { Button, Empty, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { kindOf } from '@/lib/sector';
import { formatDay } from '@/lib/text';
import type { KnowledgeDocument, KnowledgeEntry, Library } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

type Draft = Written & { inUse: boolean };

const NEW: Draft = { title: '', format: 'text', content: '', inUse: true };

function Row({ entry, onEdit, onChanged }: { entry: KnowledgeEntry; onEdit: (draft: Draft) => void; onChanged: () => Promise<void> }) {
  const { workspace, base, canManage } = useWorkspace();
  const { busy, error, run } = useAction();
  const [removing, setRemoving] = useState(false);

  const edit = () => run(async () => onEdit(await api<KnowledgeDocument>(`${base}/knowledge/${entry.id}`)));
  const post = (url: string, body?: unknown) => run(async () => {
    await api(`${base}/knowledge/${entry.id}/${url}`, { method: 'POST', body });
    await onChanged();
  });

  return (
    <li className="px-5 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="name break-words">{entry.title}</p>
          <p className="text-[12.5px] text-muted">
            {entry.inUse ? 'In use' : <span className="text-warn">{entry.toCheck ? 'Added at sign-up: read it, then switch it on' : 'Switched off'}</span>}
            {` · ${entry.format === 'table' ? 'Table' : 'Text'} · changed ${formatDay(entry.updatedAt, workspace.timezone)}`}
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button busy={busy} onClick={() => void edit()}>Change</Button>
            <Button busy={busy} onClick={() => void post('use', { inUse: !entry.inUse })}>{entry.inUse ? 'Switch off' : 'Switch on'}</Button>
            {!removing && <Button tone="danger" onClick={() => setRemoving(true)}>Remove</Button>}
            {removing && (
              <>
                <Button tone="danger" busy={busy} onClick={() => void post('remove')}>Confirm removal</Button>
                <Button onClick={() => setRemoving(false)}>Keep it</Button>
              </>
            )}
          </div>
        )}
      </div>
      {error && <div className="mt-2"><Notice tone="error">{error}</Notice></div>}
    </li>
  );
}

function reach({ call, documents }: Library) {
  if (!documents.some((d) => d.inUse)) return 'Nothing is switched on, so the assistant is told nothing from here.';
  if (!call.left) return 'Everything switched on is given to your assistant at the start of each call.';
  return `Too long to hand over in one go: ${call.included} given to your assistant at the start of a call, ${call.left} left out. Shorten them to include all.`;
}

export default function Knowledge() {
  const { workspace, base, canManage } = useWorkspace();
  // Accounts with no sector recorded keep the clinic outline they have always had.
  const outline = workspace.industry ? OUTLINES[kindOf(workspace)] : OUTLINES.clinic;
  const { data, error, reload } = useLoad(useCallback(() => api<Library>(`${base}/knowledge`), [base]));
  const [draft, setDraft] = useState<Draft | null>(null);

  async function save(fields: Fields) {
    await api(`${base}/knowledge${draft!.id ? `/${draft!.id}` : ''}`, { method: draft!.id ? 'PUT' : 'POST', body: { ...fields, inUse: draft!.inUse } });
    setDraft(null);
    await reload();
  }

  return (
    <>
      <PageHeader title="What your assistant knows" note="Timings, fees, directions and answers, in your own words. The assistant is told to say it does not know rather than guess." />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="max-w-4xl space-y-6">
          <Panel title="Library" note={data.documents.length ? reach(data) : undefined}>
            {data.documents.length === 0 ? (
              <Empty>{canManage ? 'Nothing written yet. Start with your timings and fees.' : 'Nothing written yet. Your manager can add it.'}</Empty>
            ) : (
              <ul className="divide-y divide-line">{data.documents.map((d) => <Row key={d.id} entry={d} onEdit={setDraft} onChanged={reload} />)}</ul>
            )}
            {canManage && !draft && (
              <div className="flex flex-wrap gap-2 border-t border-line p-5">
                <Button tone="primary" onClick={() => setDraft(NEW)}>Add text or a file</Button>
                {outline && <Button onClick={() => setDraft({ ...NEW, title: outline.title, content: outline.content })}>{outline.button}</Button>}
              </div>
            )}
          </Panel>
          {draft && (
            <Editor
              key={`${draft.id ?? 'new'}-${draft.revision ?? draft.title}`} draft={draft} save={save} onClose={() => setDraft(null)}
              heading={draft.id ? `Change “${draft.title}”` : 'Add to the library'}
            />
          )}
          {/* A new key clears earlier results, which may quote text that has since changed. */}
          {data.documents.length > 0 && <Ask key={data.documents.map((d) => `${d.id}${d.updatedAt}${d.inUse}`).join()} />}
        </div>
      )}
    </>
  );
}
