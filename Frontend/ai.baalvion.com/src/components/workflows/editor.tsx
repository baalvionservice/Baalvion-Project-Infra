'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { api } from '@/lib/api/client';
import type { Model } from '@/lib/types';
import type { Account, Brand, LibraryFile, Platform, Queue } from '@/lib/studio-types';
import type { Definition, Estimate, Run, Template, Workflow } from '@/lib/workflow-types';
import { canWrite, type Workspace } from '@/lib/workspaces';
import { credits as fmtCredits } from '@/lib/format';
import { LibraryPicker } from '@/components/content/library-picker';
import { FilePreview } from '@/components/content/file-preview';
import { Button, ErrorState, Field, Input, LoadingState, Notice, PageHeader, Textarea, useToast } from '@/components/ui';
import { Builder, type BuilderData } from './builder';
import { Schedules } from './schedules';

const EMPTY: Definition = { inputs: [], steps: [] };

function RunPanel({ ws, workflow, def, dirty }: { ws: Workspace; workflow: Workflow | null; def: Definition; dirty: boolean }) {
  const router = useRouter();
  const base = `/workspaces/${ws.id}`;
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, LibraryFile>>({});
  const [picking, setPicking] = useState<{ key: string; kind: LibraryFile['kind'] } | null>(null);
  const [max, setMax] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signature = JSON.stringify(def);

  useEffect(() => {
    if (!def.steps.length) return setEstimate(null);
    const t = setTimeout(() => { api.post<Estimate>(`${base}/workflows/estimate`, { definition: def }).then((r) => setEstimate(r.ok ? r.data : null)); }, 500);
    return () => clearTimeout(t);
    // signature captures def by value
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, signature]);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await api.post<Run>(`${base}/workflows/${workflow!.id}/runs`, { inputs: values, ...(max ? { maxCredits: Number(max) } : {}) });
    setBusy(false);
    if (!r.ok) return setError([r.error.message, ...(Object.values(r.error.details).flat().filter((x) => typeof x === 'string') as string[])].join(' '));
    router.push(`/dashboard/workflows/runs/${r.data.id}`);
  }

  return (
    <div className="space-y-4">
      <section className="card p-4">
        <h2 className="heading text-base">Cost</h2>
        {!estimate ? <p className="mt-2 text-sm text-muted">Complete the steps to see an estimate.</p> : estimate.steps.length === 0 ? <p className="mt-2 text-sm text-muted">No AI steps, so it costs no credits.</p> : (
          <>
            <p className="heading mt-2 text-2xl">{estimate.minCredits === estimate.maxCredits ? fmtCredits(estimate.minCredits) : `${estimate.minCredits} to ${estimate.maxCredits} credits`}</p>
            <ul className="mt-2 space-y-1 text-xs text-muted">
              {estimate.steps.map((s) => <li key={s.key} className="flex justify-between gap-2"><span>{s.name}</span><span>{s.minCredits === null ? 'no price' : s.minCredits === s.maxCredits ? s.minCredits : `${s.minCredits}–${s.maxCredits}`}{!s.ready && ' · not connected'}</span></li>)}
            </ul>
            <p className="mt-2 text-xs text-muted">{estimate.note}</p>
          </>
        )}
      </section>
      {canWrite(ws) && (
        <form onSubmit={run} className="card space-y-3 p-4">
          <h2 className="heading text-base">Run it</h2>
          {!workflow || dirty ? <p className="text-sm text-muted">Save the workflow to run it.</p> : (
            <>
              {estimate && !estimate.canRun && <Notice tone="warn">Some steps need an AI model that is not connected yet.</Notice>}
              {def.inputs.map((i) => i.type === 'text' ? (
                <Field key={i.key} label={i.label} htmlFor={`run-${i.key}`}><Textarea id={`run-${i.key}`} rows={2} required value={values[i.key] ?? ''} onChange={(e) => setValues({ ...values, [i.key]: e.target.value })} /></Field>
              ) : (
                <div key={i.key}>
                  <p className="mb-1 text-sm font-medium">{i.label}</p>
                  <div className="flex items-center gap-2">
                    {files[i.key] && <div className="h-14 w-14 overflow-hidden border border-line"><FilePreview file={files[i.key]!} /></div>}
                    <Button type="button" variant="secondary" size="sm" onClick={() => setPicking({ key: i.key, kind: i.type as LibraryFile['kind'] })}>{files[i.key] ? 'Change' : `Choose ${i.type}`}</Button>
                  </div>
                </div>
              ))}
              <Field label="Most this run may spend" htmlFor="run-max" hint="Empty means no limit."><Input id="run-max" type="number" min={0} value={max} onChange={(e) => setMax(e.target.value)} /></Field>
              {error && <ErrorState title="Not started" message={error} />}
              <Button type="submit" loading={busy} disabled={estimate ? !estimate.canRun : false} className="w-full"><Play className="h-4 w-4" /> Start run</Button>
            </>
          )}
        </form>
      )}
      <LibraryPicker workspaceId={ws.id} open={Boolean(picking)} onClose={() => setPicking(null)} kinds={picking ? [picking.kind] : undefined}
        onPick={([f]) => { if (f && picking) { setFiles({ ...files, [picking.key]: f }); setValues({ ...values, [picking.key]: f.id }); } }} />
    </div>
  );
}

export function WorkflowEditor({ ws, workflowId, templateId }: { ws: Workspace; workflowId: string | null; templateId: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const base = `/workspaces/${ws.id}`;
  const writer = canWrite(ws);
  const [workflow, setWorkflow] = useState<Workflow | null>(null);
  const [name, setName] = useState('');
  const [def, setDef] = useState<Definition | null>(workflowId ? null : EMPTY);
  const [dirty, setDirty] = useState(!workflowId);
  const [data, setData] = useState<BuilderData | null>(null);
  const [error, setError] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api.get<Model[]>('/catalog/models'), api.get<Brand[]>(`${base}/brands`), api.get<Platform[]>(`${base}/platforms`), api.get<Queue[]>(`${base}/queues`), api.get<Account[]>(`${base}/social-accounts`)])
      .then(([m, b, p, q, a]) => setData({ models: m.ok ? m.data : [], brands: b.ok ? b.data : [], platforms: p.ok ? p.data : [], queues: q.ok ? q.data : [], accounts: a.ok ? a.data : [] }));
  }, [base]);
  useEffect(() => {
    if (workflowId) {
      api.get<Workflow>(`${base}/workflows/${workflowId}`).then((r) => {
        if (!r.ok) return setError([r.error.message]);
        setWorkflow(r.data); setName(r.data.name); setDef(r.data.definition);
      });
    } else if (templateId) {
      api.get<Template[]>(`${base}/workflow-templates`).then((r) => {
        const t = r.ok ? r.data.find((x) => x.id === templateId) : null;
        if (t) { setName(t.name); setDef(t.definition); }
      });
    }
  }, [base, workflowId, templateId]);

  if (!def || !data) return error ? <ErrorState message={error.join(' ')} /> : <LoadingState rows={5} />;

  async function save() {
    if (!name.trim()) return setError(['Give the workflow a name.']);
    setBusy(true);
    setError(null);
    const body = { name: name.trim(), definition: def };
    const r = workflow ? await api.patch<Workflow>(`${base}/workflows/${workflow.id}`, { ...body, revision: workflow.revision }) : await api.post<Workflow>(`${base}/workflows`, body);
    setBusy(false);
    if (!r.ok) {
      const list = r.error.details.definition;
      return setError(Array.isArray(list) ? (list as string[]) : [r.error.message]);
    }
    setWorkflow(r.data); setDef(r.data.definition); setDirty(false);
    toast('ok', 'Saved');
    if (!workflow) router.replace(`/dashboard/workflows/${r.data.id}`);
  }
  async function remove() {
    if (!confirm('Delete this workflow? Past runs stay in history.')) return;
    const r = await api.delete(`${base}/workflows/${workflow!.id}`);
    if (!r.ok) return toast('error', r.error.message);
    router.push('/dashboard/workflows');
  }

  return (
    <>
      <Link href="/dashboard/workflows" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground"><ArrowLeft className="h-4 w-4" /> All workflows</Link>
      <PageHeader eyebrow="Workflow" title={workflow ? workflow.name : 'New workflow'}
        actions={writer ? <>{workflow && <Button variant="danger" onClick={remove}>Delete</Button>}<Button onClick={save} loading={busy} disabled={!dirty}>Save</Button></> : undefined} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-4">
          <Field label="Name" htmlFor="wf-name"><Input id="wf-name" value={name} maxLength={100} disabled={!writer} onChange={(e) => { setName(e.target.value); setDirty(true); }} /></Field>
          {error && <div role="alert" className="border border-danger/30 bg-danger/10 p-4 text-sm"><p className="font-medium">Not saved</p><ul className="mt-1 list-disc pl-5 text-muted">{error.map((e) => <li key={e}>{e}</li>)}</ul></div>}
          <Builder def={def} data={data} readOnly={!writer} onChange={(d) => { setDef(d); setDirty(true); }} />
        </div>
        <div className="space-y-4">
          <RunPanel ws={ws} workflow={workflow} def={def} dirty={dirty} />
          {workflow && !dirty && <Schedules ws={ws} workflowId={workflow.id} def={workflow.definition} />}
        </div>
      </div>
    </>
  );
}
