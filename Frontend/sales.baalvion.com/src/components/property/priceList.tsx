'use client';

import { useState } from 'react';
import { Button, Field, Notice } from '@/components/ui';
import { api } from '@/lib/api';
import { CURRENCIES } from '@/lib/property';
import { readCsv } from '@/lib/readCsv';
import { useAction } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

const MAX_BYTES = 2 * 1024 * 1024;

interface Result {
  added: number;
  changed: number;
  unchanged: number;
  problems: { row: number; problem: string }[];
}

export function PriceList({ projectId, onSaved, onClose }: { projectId: string; onSaved: () => Promise<void>; onClose: () => void }) {
  const { base } = useWorkspace();
  const { busy, error, run } = useAction();
  const [result, setResult] = useState<Result | null>(null);

  function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get('file') as File;
    setResult(null);
    void run(async () => {
      if (file.size > MAX_BYTES) throw new Error('The file is larger than 2 MB.');
      const done = await api<Result>(`${base}/property/projects/${projectId}/price-list`, {
        method: 'POST', body: { csv: await readCsv(file), currency: form.get('currency') },
      });
      setResult(done);
      await onSaved();
    });
  }

  return (
    <div className="space-y-3 bg-ground/60 p-4">
      <p className="text-[13px] text-muted">
        Save your price sheet as CSV. It needs the columns <strong>unit</strong> and <strong>type</strong>; <strong>area</strong>, <strong>price</strong>, <strong>floor</strong> and <strong>note</strong> are read if present.
        A home whose number is already here is updated.
      </p>
      <form onSubmit={upload} className="flex flex-wrap items-end gap-3">
        <Field label="Price list file"><input type="file" name="file" accept=".csv,text/csv" required className="control max-w-xs py-2" /></Field>
        <Field label="Prices are in"><select name="currency" className="control w-28">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Button type="submit" tone="primary" busy={busy}>Read the file</Button>
        <Button onClick={onClose}>Close</Button>
      </form>
      {error && <Notice tone="error">{error}</Notice>}
      {result && (
        <Notice tone={result.problems.length ? 'warn' : 'info'}>
          {result.added} added, {result.changed} changed, {result.unchanged} already the same. New and changed homes wait for your approval.
          {result.problems.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-[13px]">
              {result.problems.slice(0, 20).map((p) => <li key={`${p.row}-${p.problem}`}>Row {p.row}: {p.problem}</li>)}
              {result.problems.length > 20 && <li>and {result.problems.length - 20} more rows</li>}
            </ul>
          )}
        </Notice>
      )}
    </div>
  );
}
