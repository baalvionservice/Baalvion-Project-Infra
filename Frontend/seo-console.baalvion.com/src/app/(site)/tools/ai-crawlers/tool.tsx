'use client';

import { useState } from 'react';
import { DataTable } from '@/components/dataTable';
import { Field, Notice, Panel } from '@/components/ui';
import { summarise, type LogSummary } from '@/lib/crawlerLog';
import { number } from '@/lib/text';

const MAX_BYTES = 50 * 1024 * 1024;
const KINDS = { search: 'Search', 'ai-search': 'AI search', 'ai-user': 'A person using AI', training: 'AI training' } as const;

export function CrawlerTool() {
  const [summary, setSummary] = useState<LogSummary | null>(null);
  const [error, setError] = useState('');

  async function read(file: File | undefined) {
    setSummary(null);
    setError('');
    if (!file) return;
    if (file.size > MAX_BYTES) { setError('Choose a file under 50 MB, or a part of the log.'); return; }
    if (/\.(gz|zip)$/i.test(file.name)) { setError('Unpack the file first.'); return; }
    setSummary(summarise(await file.text()));
  }

  const seen = summary?.bots.filter((b) => b.visits) ?? [];
  return (
    <div className="space-y-6">
      <div className="panel p-5">
        <Field label="Your web server’s access log" hint="nginx or Apache format. The file is read in your browser and is not uploaded.">
          <input type="file" className="control py-2" onChange={(e) => void read(e.target.files?.[0])} />
        </Field>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {summary && summary.understood === 0 && <Notice tone="warn">No lines could be understood. This tool reads the common and combined log formats.</Notice>}
      {summary && summary.understood > 0 && (
        <>
          <Panel title="Visits by crawler" note={`${number(summary.understood)} of ${number(summary.lines)} lines read`}>
            <div className="overflow-x-auto"><table className="sheet">
              <thead><tr><th>Who</th><th>Used for</th><th>Visits</th><th>Failed</th><th>Last seen</th></tr></thead>
              <tbody>{summary.bots.map((b) => (
                <tr key={b.token}><td>{b.who}<span className="block text-[12.5px] text-muted">{b.token}</span></td><td>{KINDS[b.kind]}</td><td className="tabular-nums">{number(b.visits)}</td><td className="tabular-nums">{number(b.failed)}</td><td>{b.last ?? 'Not seen'}</td></tr>
              ))}</tbody>
            </table></div>
          </Panel>
          {seen.map((b) => (
            <details key={b.token} className="panel"><summary className="cursor-pointer px-5 py-3.5 font-semibold text-ink">Pages {b.token} asked for</summary>
              <DataTable file={`${b.token}.csv`} size={10} head={['Page', 'Visits']} rows={b.pages} />
            </details>
          ))}
        </>
      )}
      <p className="text-muted">Any program can claim to be one of these crawlers. To be certain, check the visitor’s address against the list its owner publishes.</p>
    </div>
  );
}
