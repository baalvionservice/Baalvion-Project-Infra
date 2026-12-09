'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { Button, Empty, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api, ApiFailure } from '@/lib/api';
import { CAMPAIGN_LABEL, download, toCsv, type CampaignRow } from '@/lib/campaigns';
import { readCsv } from '@/lib/readCsv';
import { kindOf } from '@/lib/sector';
import type { AgentSummary, Project } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

const MAX_BYTES = 2 * 1024 * 1024;
const SAMPLE = [['name', 'phone', 'consent_voice', 'consent_date', 'consent_source'], ['Sample person (delete this row)', '+919000000000', 'yes', '2026-01-31', 'Website enquiry form']];

function NewCampaign({ agents, projects, sources }: { agents: AgentSummary[]; projects: Project[]; sources: { id: string; name: string }[] }) {
  const { base, path } = useWorkspace();
  const router = useRouter();
  const { busy, error, run } = useAction();
  const [kind, setKind] = useState<'file' | 'leads' | 'source'>('file');

  function make(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(async () => {
      const projectId = String(form.get('projectId') ?? '') || null;
      let list: Record<string, unknown> = { kind, projectId };
      if (kind === 'source') list = { ...list, sourceId: form.get('sourceId') };
      if (kind === 'file') {
        const file = form.get('file') as File;
        if (file.size > MAX_BYTES) throw new ApiFailure('The file is larger than 2 MB.', 400);
        list = { ...list, filename: file.name, csv: await readCsv(file) };
        if (form.get('declare') === 'on') list = { ...list, declaration: { source: String(form.get('declareSource')).trim(), date: String(form.get('declareDate')) } };
      }
      const made = await api<{ id: string }>(`${base}/campaigns`, {
        method: 'POST', body: { name: String(form.get('name')).trim(), agentId: form.get('agentId'), lines: Number(form.get('lines')), list },
      });
      router.push(`${path}/campaigns/${made.id}`);
    });
  }

  if (!agents.length) {
    return <Notice tone="warn">A campaign needs a published assistant that makes calls. <Link href={`${path}/agents`} className="underline underline-offset-4">Set one up</Link></Notice>;
  }

  return (
    <Panel title="New campaign" note="Nobody is rung until you press Start on the next page">
      <form onSubmit={make} className="grid gap-3 p-4 sm:grid-cols-2">
        <Field label="Name"><input name="name" required minLength={2} maxLength={120} className="control" /></Field>
        <Field label="Assistant">
          <select name="agentId" className="control">{agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        </Field>
        <Field label="Who to ring">
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="control">
            <option value="file">A list I upload</option>
            <option value="leads">Leads already here and ready</option>
            {sources.length > 0 && <option value="source">Each new enquiry, as it arrives</option>}
          </select>
        </Field>
        {kind === 'source' && (
          <Field label="Lead source" hint="This campaign keeps running until you pause or stop it">
            <select name="sourceId" className="control">{sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          </Field>
        )}
        {projects.length > 0 && (
          <Field label="Project (optional)">
            <select name="projectId" className="control"><option value="">Any</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          </Field>
        )}
        <Field label="Calls at the same time" hint="Never more than your calling accounts allow"><input name="lines" type="number" min={1} max={100} defaultValue={10} required className="control" /></Field>
        {kind === 'file' && (
          <div>
            <Field label="List file (CSV)"><input type="file" name="file" accept=".csv,text/csv" required className="control py-2" /></Field>
            <p className="mt-1 text-[12.5px] text-muted">
              Columns: name and phone, and for each person consent_voice (yes), consent_date and consent_source. A person without agreement on record is not rung, unless you declare it below.{' '}
              <button type="button" className="link" onClick={() => download('campaign-list.csv', toCsv(SAMPLE))}>Download a blank example</button>
            </p>
          </div>
        )}
        {kind === 'file' && (
          <fieldset className="space-y-3 rounded-md border border-line p-4 sm:col-span-2">
            <legend className="px-1 text-[13px] font-medium text-ink">My file has only names and numbers</legend>
            <label className="flex items-start gap-3">
              <input type="checkbox" name="declare" className="mt-1 h-4 w-4 accent-[rgb(var(--accent))]" />
              <span>I confirm that everyone in this file agreed to be called about this offer, and that I can show proof if asked. I understand this is recorded with my business name.</span>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Where did they agree?" hint="For example: our website form, or a Facebook lead ad"><input name="declareSource" minLength={5} maxLength={150} className="control" /></Field>
              <Field label="On what day?" hint="The day they agreed, or the day the leads came in"><input type="date" name="declareDate" max={new Date().toISOString().slice(0, 10)} className="control" /></Field>
            </div>
          </fieldset>
        )}
        {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
        <div className="sm:col-span-2"><Button type="submit" tone="primary" busy={busy}>Make the campaign</Button></div>
      </form>
    </Panel>
  );
}

export default function CampaignsPage() {
  const { workspace, base, path, canManage } = useWorkspace();
  const load = useCallback(async () => {
    if (!canManage) return null;
    const [campaigns, agents, projects, leadSources] = await Promise.all([
      api<CampaignRow[]>(`${base}/campaigns`), api<AgentSummary[]>(`${base}/agents`), api<Project[]>(`${base}/projects`),
      api<{ sources: { id: string; name: string }[] }>(`${base}/lead-sources`),
    ]);
    return { campaigns, agents: agents.filter((a) => a.publishedVersion && a.status !== 'archived' && a.direction !== 'inbound'), projects, sources: leadSources.sources };
  }, [base, canManage]);
  const { data, error } = useLoad(load);

  if (!canManage) return <Notice>Only owners and managers run campaigns.</Notice>;

  return (
    <>
      <PageHeader title="Campaigns" note="Give the assistant a list and it rings everyone who may be rung, several at a time, and reports each result." />
      {kindOf(workspace) === 'property' && <p className="-mt-4 mb-6 text-[13px]">The assistant quotes only approved prices. <Link href={`${path}/homes`} className="link">Check your homes and prices first</Link></p>}
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="space-y-6">
          <Panel title="Your campaigns">
            {data.campaigns.length === 0 ? <Empty>None yet.</Empty> : (
              <ul className="divide-y divide-line">
                {data.campaigns.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <Link href={`${path}/campaigns/${c.id}`} className="name break-words underline-offset-4 hover:underline">{c.name}</Link>
                      <p className="text-[12.5px] text-muted">{c.agentName} · {c.total} people · {c.dialled} rung · {c.spoken} spoken to</p>
                    </div>
                    <span className="text-[13px] font-medium text-ink">{CAMPAIGN_LABEL[c.status]}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {workspace.isDemo ? <Notice>A demo account never rings anyone.</Notice> : <NewCampaign agents={data.agents} projects={data.projects} sources={data.sources} />}
        </div>
      )}
    </>
  );
}
