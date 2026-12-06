'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { Button, Empty, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { CHANNEL_LABEL, CHANNELS, formatWhen, leadName } from '@/lib/text';
import type { Channel, Project } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

interface Source {
  id: string;
  name: string;
  projectName: string | null;
  consentText: string;
  channels: Channel[];
  active: boolean;
  received: number;
  lastAt: string | null;
}

interface Enquiry {
  id: string;
  source: string;
  leadId: string | null;
  fullName: string | null;
  phone: string | null;
  email: string | null;
  outcome: 'created' | 'merged' | 'rejected' | 'test';
  problem: string;
  message: string;
  receivedAt: string;
}

const OUTCOME = { created: 'New lead', merged: 'Already on your list', rejected: 'Not taken', test: 'Test from the sender' };

interface Made {
  name: string;
  key: string;
}

function Copy({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="min-w-0 flex-1 basis-64"><Field label={label}><input readOnly value={value} onFocus={(e) => e.target.select()} className="control font-mono text-[12.5px]" /></Field></div>
      <Button onClick={() => void navigator.clipboard.writeText(value).then(() => setCopied(true), () => setCopied(false))}>{copied ? 'Copied' : 'Copy'}</Button>
    </div>
  );
}

function Address({ made }: { made: Made }) {
  const origin = window.location.origin;
  return (
    <section aria-label="New address" className="panel space-y-4 border-accent p-5">
      <p><strong className="text-ink">Copy these now.</strong> They are shown only this once. Anyone who has them can send you enquiries.</p>
      <Copy label="A ready form to share as a link" value={`${origin}/enquire/${made.key}`} />
      <Copy label="For a website developer, Google lead forms, Zapier or Make" value={`${origin}/hooks/enquiry/${made.key}`} />
      <p className="text-[13px] text-muted">
        Send a POST with JSON or an ordinary web form. Fields: name, phone, email, message, id (your own number for the enquiry) and consent (yes, only if the person ticked your box).
      </p>
    </section>
  );
}

function SourceRow({ source, onChanged, onMade }: { source: Source; onChanged: () => Promise<void>; onMade: (made: Made) => void }) {
  const { workspace, base } = useWorkspace();
  const { busy, error, run } = useAction();
  const [renewing, setRenewing] = useState(false);
  const url = `${base}/lead-sources/${source.id}`;

  return (
    <li className="px-5 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <p className="name break-words">{source.name}</p>
          <p className="text-[12.5px] text-muted">
            {source.active ? 'On' : <span className="text-warn">Switched off</span>}
            {` · ${source.received} received`}
            {source.lastAt && ` · last ${formatWhen(source.lastAt, workspace.timezone)}`}
            {source.projectName && ` · ${source.projectName}`}
          </p>
          <p className="break-words text-[12.5px] text-muted">
            {source.channels.length ? `A ticked box allows: ${source.channels.map((c) => CHANNEL_LABEL[c]).join(', ')}. “${source.consentText}”` : 'Gives no permission to contact; record it for each person.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button busy={busy} onClick={() => void run(async () => { await api(`${url}/active`, { method: 'POST', body: { active: !source.active } }); await onChanged(); })}>
            {source.active ? 'Switch off' : 'Switch on'}
          </Button>
          {!renewing && <Button onClick={() => setRenewing(true)}>New address</Button>}
          {renewing && (
            <>
              <Button tone="danger" busy={busy} onClick={() => void run(async () => { onMade(await api<Made>(`${url}/renew`, { method: 'POST' })); setRenewing(false); })}>Stop the old one now</Button>
              <Button onClick={() => setRenewing(false)}>Keep it</Button>
            </>
          )}
        </div>
      </div>
      {error && <div className="mt-2"><Notice tone="error">{error}</Notice></div>}
    </li>
  );
}

function NewSource({ projects, onMade }: { projects: Project[]; onMade: (made: Made) => Promise<void> }) {
  const { workspace, base } = useWorkspace();
  const { busy, error, run } = useAction();

  function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const body = {
      name: String(form.get('name')).trim(), projectId: String(form.get('projectId') ?? '') || null,
      consentText: String(form.get('consentText')).trim(), channels: form.getAll('channels'),
    };
    void run(async () => {
      const made = await api<Made>(`${base}/lead-sources`, { method: 'POST', body });
      element.reset();
      await onMade(made);
    });
  }

  return (
    <Panel title="Add a lead source" note="One for each place enquiries come from, so the report can tell them apart">
      <form onSubmit={add} className="grid gap-3 p-4 sm:grid-cols-2">
        <Field label="Name" hint="Such as Website or Google ads"><input name="name" required minLength={2} maxLength={80} className="control" /></Field>
        {projects.length > 0 && (
          <Field label="Project (optional)">
            <select name="projectId" className="control"><option value="">None</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          </Field>
        )}
        <div className="sm:col-span-2">
          <Field label="The words people tick to agree" hint="Write exactly what your form shows">
            <input name="consentText" maxLength={500} defaultValue={`${workspace.name} may contact me about my enquiry.`} className="control" />
          </Field>
        </div>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1 text-[13px] font-medium text-ink">Those words allow</legend>
          <div className="flex flex-wrap gap-x-5">
            {CHANNELS.map((c) => (
              <label key={c} className="flex min-h-11 items-center gap-2">
                <input type="checkbox" name="channels" value={c} defaultChecked={c === 'voice'} className="h-4 w-4 accent-[rgb(var(--accent))]" />{CHANNEL_LABEL[c]}
              </label>
            ))}
          </div>
        </fieldset>
        {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
        <div className="sm:col-span-2"><Button type="submit" tone="primary" busy={busy}>Make the address</Button></div>
      </form>
    </Panel>
  );
}

export default function SourcesPage() {
  const { workspace, base, path, canManage } = useWorkspace();
  const [made, setMade] = useState<Made | null>(null);
  const load = useCallback(async () => {
    if (!canManage) return null;
    const [state, projects] = await Promise.all([
      api<{ sources: Source[]; recent: Enquiry[] }>(`${base}/lead-sources`),
      api<Project[]>(`${base}/projects`),
    ]);
    return { ...state, projects };
  }, [base, canManage]);
  const { data, error, reload } = useLoad(load);

  if (!canManage) return <Notice>Only owners and managers set up lead sources.</Notice>;

  return (
    <>
      <PageHeader title="Lead sources" note="Enquiries from your website or advertising arrive here as leads by themselves." />
      {workspace.isDemo && <Notice>A demo account cannot collect real people’s details.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="space-y-6">
          {made && <Address made={made} />}
          <Panel title="Your sources">
            {data.sources.length === 0 ? <Empty>None yet.</Empty> : (
              <ul className="divide-y divide-line">{data.sources.map((s) => <SourceRow key={s.id} source={s} onChanged={reload} onMade={setMade} />)}</ul>
            )}
          </Panel>
          <Panel title="Latest enquiries">
            {data.recent.length === 0 ? <Empty>Nothing has arrived yet.</Empty> : (
              <ul className="divide-y divide-line">
                {data.recent.map((e) => (
                  <li key={e.id} className="px-5 py-3">
                    <p>
                      {e.leadId ? <Link href={`${path}/leads/${e.leadId}`} className="name break-words underline-offset-4 hover:underline">{leadName(e)}</Link> : <span className="text-ink">{OUTCOME[e.outcome]}</span>}
                      <span className="ml-3 text-[12.5px] text-muted">{formatWhen(e.receivedAt, workspace.timezone)} · {e.source}{e.leadId && ` · ${OUTCOME[e.outcome]}`}{e.problem && ` · ${e.problem}`}</span>
                    </p>
                    {e.message && <p className="break-words">{e.message}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {!workspace.isDemo && <NewSource projects={data.projects} onMade={async (m) => { setMade(m); await reload(); }} />}
        </div>
      )}
    </>
  );
}
