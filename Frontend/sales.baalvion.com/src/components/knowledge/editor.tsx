'use client';

import { useState } from 'react';
import { Button, Field, Notice, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import type { KnowledgeDocument } from '@/lib/types';
import { useAction } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

const MAX = 100000;

// Headings only. Nothing under them is saved until the business writes it.
export const CLINIC_OUTLINE = `# Timings


# Address, directions and parking


# Treatments and fees


# Doctors


# Booking, changing and cancelling


# Payment and insurance


# Before and after a visit

`;

export type Draft = Pick<KnowledgeDocument, 'title' | 'format' | 'content' | 'inUse'> & { id?: string; revision?: number };

export function Editor({ draft, onSaved, onClose }: { draft: Draft; onSaved: () => Promise<void>; onClose: () => void }) {
  const { base } = useWorkspace();
  const { busy, error, run } = useAction();
  const [title, setTitle] = useState(draft.title);
  const [content, setContent] = useState(draft.content);
  const [format, setFormat] = useState(draft.format);
  const [fileProblem, setFileProblem] = useState('');

  async function choose(file: File | undefined) {
    setFileProblem('');
    if (!file) return;
    if (!/\.(txt|md|csv)$/i.test(file.name)) return setFileProblem('Only .txt, .md and .csv files can be read. For Word or PDF, copy the text and paste it below.');
    const text = await file.text();
    if (text.length > MAX) return setFileProblem('That file is too long. Split it into smaller files.');
    setContent(text);
    setFormat(/\.csv$/i.test(file.name) ? 'table' : 'text');
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 120));
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => {
      const body = { title: title.trim(), format, content, inUse: draft.inUse, ...(draft.id && { revision: draft.revision }) };
      await api(`${base}/knowledge${draft.id ? `/${draft.id}` : ''}`, { method: draft.id ? 'PUT' : 'POST', body });
      await onSaved();
    });
  }

  return (
    <Panel title={draft.id ? `Change “${draft.title}”` : 'Add to the library'} note="Do not put patients’ or customers’ names, numbers or records here.">
      <form onSubmit={submit} className="grid gap-4 p-5">
        <Field label="Or bring a file" hint=".txt, .md or a .csv price list"><input type="file" accept=".txt,.md,.csv,text/plain,text/csv" onChange={(e) => void choose(e.target.files?.[0])} className="control py-1.5" /></Field>
        {fileProblem && <Notice tone="warn">{fileProblem}</Notice>}
        <Field label="Title"><input autoFocus required minLength={2} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} className="control" /></Field>
        <Field
          label={format === 'table' ? 'Table' : 'Text'}
          hint={format === 'table' ? 'The first row names the columns, for example: Treatment,Fee' : 'Start a heading with # so each answer keeps its subject.'}
        >
          <textarea required rows={14} maxLength={MAX} value={content} onChange={(e) => setContent(e.target.value)} className="control py-2 leading-relaxed" />
        </Field>
        <label className="flex items-center gap-2"><input type="checkbox" checked={format === 'table'} onChange={(e) => setFormat(e.target.checked ? 'table' : 'text')} />This is a table with commas between columns</label>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" tone="primary" busy={busy}>Save</Button>
          <Button onClick={onClose}>Close without saving</Button>
        </div>
      </form>
    </Panel>
  );
}
