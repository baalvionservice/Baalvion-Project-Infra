'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api, ApiFailure } from '@/lib/api';
import { readCsv } from '@/lib/readCsv';
import { importNote } from '@/lib/text';
import type { ImportResult, Project } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

const MAX_BYTES = 2 * 1024 * 1024;
const SHOWN_ROWS = 100;

interface Chosen {
  filename: string;
  csv: string;
}

export default function ImportPage() {
  const { base, path, canManage } = useWorkspace();
  const load = useCallback(() => api<Project[]>(`${base}/projects`), [base]);
  const projects = useLoad(load);
  const { busy, error, run } = useAction();
  const [file, setFile] = useState<Chosen | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [projectId, setProjectId] = useState('');
  const [headers, setHeaders] = useState<string[] | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [done, setDone] = useState<ImportResult | null>(null);

  if (!canManage) return <Notice>Only owners and managers can import leads.</Notice>;

  const reset = () => {
    setPreview(null);
    setDone(null);
  };

  async function choose(chosen: File | undefined) {
    reset();
    setHeaders(null);
    setMapping({});
    setFileProblem(null);
    setFile(null);
    if (!chosen) return;
    if (chosen.size > MAX_BYTES) {
      setFileProblem('The file is larger than 2 MB. Split it into smaller files.');
      return;
    }
    setFile({ filename: chosen.name.slice(0, 200), csv: await readCsv(chosen) });
  }

  const send = (dryRun: boolean) =>
    run(async () => {
      if (!file) return;
      try {
        const result = await api<ImportResult>(`${base}/imports`, {
          method: 'POST',
          body: { ...file, dryRun, ...(projectId ? { projectId } : {}), ...(Object.keys(mapping).length ? { mapping } : {}) },
        });
        setHeaders(null);
        if (dryRun) setPreview(result);
        else {
          setPreview(null);
          setDone(result);
        }
      } catch (err) {
        const details = err instanceof ApiFailure ? (err.details as { headers?: string[] } | undefined) : undefined;
        if (details?.headers) setHeaders(details.headers);
        throw err;
      }
    });

  function addProject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const name = String(new FormData(element).get('name')).trim();
    void run(async () => {
      const made = await api<Project>(`${base}/projects`, { method: 'POST', body: { name } });
      element.reset();
      await projects.reload();
      setProjectId(made.id);
      reset();
    });
  }

  const noted = preview?.rows?.filter((r) => r.errors.length || r.warnings.length) ?? [];

  return (
    <>
      <PageHeader title="Import leads" note="CSV, up to 2,000 rows. Check the file first; nothing is saved until you import." />
      <div className="space-y-6">
        <Panel title="1. Choose a file">
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Field label="CSV file" hint="Needs a phone or email column">
              <input type="file" accept=".csv,.tsv,.txt,text/csv" onChange={(e) => void choose(e.target.files?.[0])} className="control py-1.5" />
            </Field>
            <Field label="Project">
              <select value={projectId} onChange={(e) => { setProjectId(e.target.value); reset(); }} className="control">
                <option value="">No project</option>
                {projects.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
          </div>
          <form onSubmit={addProject} className="flex flex-wrap items-end gap-2 border-t border-line p-4">
            <Field label="New project"><input name="name" required minLength={2} maxLength={160} className="control w-72 max-w-full" /></Field>
            <Button type="submit" busy={busy}>Add project</Button>
          </form>
          <p className="border-t border-line p-4 text-[13px] text-muted">
            Consent columns are optional: <span className="font-mono">consent_voice</span>, <span className="font-mono">consent_whatsapp</span>,{' '}
            <span className="font-mono">consent_email</span>, <span className="font-mono">consent_sms</span> (yes or no), with{' '}
            <span className="font-mono">consent_date</span> and <span className="font-mono">consent_source</span>. A yes without both is ignored.
          </p>
        </Panel>

        {fileProblem && <Notice tone="error">{fileProblem}</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
        {projects.error && <Notice tone="error">{projects.error}</Notice>}

        {headers && (
          <Panel title="Tell us which columns to use">
            <div className="grid gap-4 p-4 sm:grid-cols-3">
              {(['fullName', 'phone', 'email'] as const).map((field) => (
                <Field key={field} label={field === 'fullName' ? 'Name' : field === 'phone' ? 'Phone' : 'Email'}>
                  <select
                    className="control"
                    value={mapping[field] ?? ''}
                    onChange={(e) => setMapping(({ [field]: _, ...rest }) => (e.target.value ? { ...rest, [field]: e.target.value } : rest))}
                  >
                    <option value="">Detect automatically</option>
                    {headers.filter(Boolean).map((h, i) => <option key={`${h}-${i}`} value={h}>{h}</option>)}
                  </select>
                </Field>
              ))}
            </div>
          </Panel>
        )}

        {!done && <Button tone="primary" busy={busy} disabled={!file} onClick={() => void send(true)}>Check file</Button>}

        {preview && (
          <Panel title="2. What will happen">
            {preview.alreadyImported ? (
              <p className="p-4">This exact file was already imported. Importing it again changes nothing.</p>
            ) : (
              <>
                <dl className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
                  {([['New leads', preview.summary.created], ['Merged duplicates', preview.summary.merged], ['Rejected rows', preview.summary.rejected], ['Consent records', preview.summary.consentRecords]] as const).map(([label, value]) => (
                    <div key={label} className="bg-surface p-4">
                      <dt className="text-[13px] text-muted">{label}</dt>
                      <dd className="font-mono text-[28px] text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
                {noted.length > 0 && (
                  <div className="overflow-x-auto border-t border-line">
                    <table className="sheet">
                      <thead><tr><th>Row</th><th>Result</th><th>Notes</th></tr></thead>
                      <tbody>
                        {noted.slice(0, SHOWN_ROWS).map((r) => (
                          <tr key={r.rowNumber}>
                            <td className="font-mono">{r.rowNumber}</td>
                            <td>{r.outcome === 'rejected' ? 'Rejected' : r.outcome === 'merged' ? 'Merged' : 'New'}</td>
                            <td>{[...r.errors, ...r.warnings].map(importNote).join('; ')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {noted.length > SHOWN_ROWS && <p className="p-4 text-muted">Showing the first {SHOWN_ROWS} of {noted.length} rows with notes.</p>}
                  </div>
                )}
                <div className="border-t border-line p-4">
                  <Button tone="primary" busy={busy} disabled={preview.summary.created + preview.summary.merged === 0} onClick={() => void send(false)}>
                    Import {preview.summary.created + preview.summary.merged} rows
                  </Button>
                </div>
              </>
            )}
          </Panel>
        )}

        {done && (
          <Notice>
            Imported: {done.summary.created} new, {done.summary.merged} merged, {done.summary.rejected} rejected.{' '}
            <Link href={`${path}/leads`} className="link">See the leads</Link>
          </Notice>
        )}
      </div>
    </>
  );
}
