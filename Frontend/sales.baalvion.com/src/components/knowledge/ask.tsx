'use client';

import { useState } from 'react';
import { Button, Field, Notice, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import type { Passage } from '@/lib/types';
import { useAction } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

/** Lets the owner check, before any caller does, whether a question can be answered. */
export function Ask() {
  const { base } = useWorkspace();
  const { busy, error, run } = useAction();
  const [result, setResult] = useState<{ question: string; passages: Passage[] } | null>(null);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = String(new FormData(event.currentTarget).get('question') ?? '').trim();
    void run(async () => {
      const { passages } = await api<{ passages: Passage[] }>(`${base}/knowledge/search?q=${encodeURIComponent(question)}`);
      setResult({ question, passages });
    });
  }

  return (
    <Panel title="Try a caller’s question" note="See what is found in your library for it. This searches words, so write your notes in the languages your callers use.">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3 p-5">
        <div className="min-w-0 flex-1 basis-64">
          <Field label="Question"><input name="question" required minLength={2} maxLength={300} placeholder="What are your timings on Saturday?" className="control" /></Field>
        </div>
        <Button type="submit" tone="primary" busy={busy}>Search</Button>
      </form>
      {error && <div className="px-5 pb-5"><Notice tone="error">{error}</Notice></div>}
      {result && (
        <div aria-live="polite" className="border-t border-line">
          {result.passages.length === 0 ? (
            <p className="p-5 text-warn">Nothing found for “{result.question}”. If callers ask this, add the answer below.</p>
          ) : (
            <ol className="divide-y divide-line">
              {result.passages.map((p) => (
                <li key={`${p.documentId}-${p.heading}-${p.text.slice(0, 40)}`} className="px-5 py-3.5">
                  <p className="name">{p.heading}</p>
                  <p className="whitespace-pre-line break-words">{p.text}</p>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </Panel>
  );
}
