'use client';

import { useState } from 'react';
import { Button, Field, Notice, Panel } from '@/components/ui';
import { ACCEPTED, FileProblem, readDocument } from '@/lib/readDocument';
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
  const [reading, setReading] = useState(false);
  const [converted, setConverted] = useState(false);

  async function choose(file: File | undefined) {
    setFileProblem('');
    setConverted(false);
    if (!file) return;
    setReading(true);
    try {
      const read = await readDocument(file);
      if (read.text.length > MAX) throw new FileProblem('That file holds too much text. Split it into smaller files.');
      setContent(read.text);
      setFormat(read.format);
      setConverted(read.converted);
      if (!title) setTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 120));
    } catch (problem) {
      setFileProblem(problem instanceof FileProblem ? problem.message : 'The file could not be opened. Try again.');
    } finally {
      setReading(false);
    }
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(() => save({ title: title.trim(), format, content, ...(draft.id && { revision: draft.revision }) }));
  }

  return (
    <Panel title={heading} note="Do not put patients’ or customers’ names, numbers or records here.">
      <form onSubmit={submit} className="grid gap-4 p-5">
        <Field label="Or bring a file" hint="PDF, Word (.docx), .txt, .md or a .csv price list"><input type="file" accept={ACCEPTED} disabled={reading} onChange={(e) => void choose(e.target.files?.[0])} className="control py-1.5" /></Field>
        {reading && <Notice>Reading the file…</Notice>}
        {fileProblem && <Notice tone="warn">{fileProblem}</Notice>}
        {converted && <Notice tone="warn">Read the text below before saving. Columns, tables and Indian-language text can come out wrong, and pictures are left out.</Notice>}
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
          <Button type="submit" tone="primary" busy={busy} disabled={reading}>Save</Button>
          <Button onClick={onClose}>Close without saving</Button>
        </div>
      </form>
    </Panel>
  );
}
