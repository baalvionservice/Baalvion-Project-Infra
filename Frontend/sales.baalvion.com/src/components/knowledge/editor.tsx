'use client';

import { useState } from 'react';
import { Button, Field, Notice, Panel } from '@/components/ui';
import type { Kind } from '@/lib/sector';
import type { KnowledgeDocument } from '@/lib/types';
import { useAction } from '@/lib/useLoad';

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

export const PROPERTY_OUTLINE = `# Project and location


# Flat types and sizes


# Prices and payment plan


# Registration number and possession


# Amenities


# Site visits: timings and how to reach


# Home loans and documents

`;

/** A starting set of headings for the kinds of business that have one. */
export const OUTLINES: Partial<Record<Kind, { button: string; title: string; content: string }>> = {
  clinic: { button: 'Start from a clinic outline', title: 'About our clinic', content: CLINIC_OUTLINE },
  property: { button: 'Start from a project outline', title: 'About our project', content: PROPERTY_OUTLINE },
};

export type Draft = Pick<KnowledgeDocument, 'title' | 'format' | 'content'> & { id?: string; revision?: number };

export type Fields = Pick<Draft, 'title' | 'format' | 'content' | 'revision'>;

interface Props {
  draft: Draft;
  heading: string;
  save: (fields: Fields) => Promise<void>;
  onClose: () => void;
}

export function Editor({ draft, heading, save, onClose }: Props) {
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
    void run(() => save({ title: title.trim(), format, content, ...(draft.id && { revision: draft.revision }) }));
  }

  return (
    <Panel title={heading} note="Do not put patients’ or customers’ names, numbers or records here.">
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
