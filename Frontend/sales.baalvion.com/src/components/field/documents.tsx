'use client';

import { useCallback, useState } from 'react';
import { CLINIC_OUTLINE, Editor, type Draft, type Fields } from '@/components/knowledge/editor';
import { Button, Notice, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import type { Customer, PreparedDocument, PreparedEntry } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

const NEW: Draft = { title: '', format: 'text', content: '' };
const MEDICAL = ['dental', 'healthcare'];

function Row({ entry, url, onEdit, onChanged }: { entry: PreparedEntry; url: string; onEdit: (draft: Draft) => void; onChanged: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const [removing, setRemoving] = useState(false);

  const edit = () => run(async () => onEdit(await api<PreparedDocument>(`${url}/${entry.id}`)));
  const remove = () => run(async () => {
    await api(`${url}/${entry.id}/remove`, { method: 'POST' });
    await onChanged();
  });

  return (
    <li className="space-y-2 px-5 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="name break-words">{entry.title}</p>
          <p className="text-[12.5px] text-muted">{entry.format === 'table' ? 'Table' : 'Text'} · {entry.characters.toLocaleString('en-GB')} characters</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button busy={busy} onClick={() => void edit()}>Change</Button>
          {!removing && <Button tone="danger" onClick={() => setRemoving(true)}>Remove</Button>}
          {removing && (
            <>
              <Button tone="danger" busy={busy} onClick={() => void remove()}>Confirm removal</Button>
              <Button onClick={() => setRemoving(false)}>Keep it</Button>
            </>
          )}
        </div>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </li>
  );
}

/** What the salesperson writes down on the visit, so the account is not empty on its first day. */
export function Documents({ customer }: { customer: Customer }) {
  const url = `/sales/customers/${customer.id}/documents`;
  const { data, error, reload } = useLoad(useCallback(() => api<PreparedEntry[]>(url), [url]));
  const [draft, setDraft] = useState<Draft | null>(null);

  async function save(fields: Fields) {
    await api(`${url}${draft!.id ? `/${draft!.id}` : ''}`, { method: draft!.id ? 'PUT' : 'POST', body: fields });
    setDraft(null);
    await reload();
  }

  return (
    <>
      <Panel title="Their information" note="Moves into their own account when they join. Their assistant uses it only after they have read it.">
        {error && <div className="p-5"><Notice tone="error">{error}</Notice></div>}
        {data && data.length === 0 && <p className="px-5 pt-5 text-muted">Nothing yet. Ask for their timings, fees, services and directions.</p>}
        {data && data.length > 0 && (
          <ul className="divide-y divide-line">{data.map((d) => <Row key={d.id} entry={d} url={url} onEdit={setDraft} onChanged={reload} />)}</ul>
        )}
        {data && !draft && (
          <div className="flex flex-wrap gap-2 p-5">
            <Button tone="primary" onClick={() => setDraft(NEW)}>Add text or a file</Button>
            {MEDICAL.includes(customer.industry) && (
              <Button onClick={() => setDraft({ ...NEW, title: 'About our clinic', content: CLINIC_OUTLINE })}>Start from a clinic outline</Button>
            )}
          </div>
        )}
      </Panel>
      {draft && (
        <Editor
          key={`${draft.id ?? 'new'}-${draft.revision ?? draft.title}`} draft={draft} save={save} onClose={() => setDraft(null)}
          heading={draft.id ? `Change “${draft.title}”` : `Add for ${customer.businessName}`}
        />
      )}
    </>
  );
}
