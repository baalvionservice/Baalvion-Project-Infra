'use client';

import { useState } from 'react';
import { CheckCircle2, ExternalLink, Plus, XCircle } from 'lucide-react';
import { api } from '@/lib/api/client';
import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td, usd } from '@/components/admin/table';
import { relativeTime } from '@/lib/format';
import { Badge, Button, Dialog, ErrorState, Field, Input, LoadingState, Notice, PageHeader, Textarea, useToast } from '@/components/ui';

interface Credential { name: string; label: string; required: boolean; env: string; source: 'central' | 'console' | 'environment' | null; last4: string | null }
interface Provider {
  id: string; name: string; adapter: string | null; enabled: boolean; configured: boolean; priority: number; maxInflight: number; timeoutMs: number;
  docsUrl: string | null; pricingUrl: string | null; termsUrl: string | null; authMethod: string | null; rateLimitNote: string | null;
  termsSummary: string | null; allowTesting: boolean; allowApp: boolean; allowApi: boolean; permissionNote: string | null; permissionAt: string | null;
  health: { lastSuccessAt: string | null; lastFailureAt: string | null; lastError: string | null; consecutiveFailures: number; circuitOpen: boolean; lastCheckedAt: string | null; lastCheckOk: boolean | null; lastCheckDetail: string | null };
  credentials: Credential[];
  stats30d: { requests: number; succeeded: number; failed: number; costUsdMicros: number };
  models: { total: number; enabled: number; verified: number };
}
interface Authorization { channel: 'testing' | 'app' | 'api'; granted: boolean; note: string | null; restrictions: string | null; at: string }
const CHANNEL = { testing: 'Internal testing', app: 'Web app', api: 'Developer API' } as const;
interface Failure { jobId: string; modelId: string; code: string; message: string; at: string }

const when = (v: string | null) => (v ? relativeTime(v) : 'never');

function ProviderCard({ p, reload }: { p: Provider; reload: () => Promise<void> }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Credential | null>(null);
  const [permission, setPermission] = useState<'allowApp' | 'allowApi' | null>(null);
  const [failures, setFailures] = useState<Failure[] | null>(null);
  const [history, setHistory] = useState<Authorization[] | null>(null);

  const patch = async (body: Record<string, unknown>) => {
    const r = await api.patch(`/admin/providers/${p.id}`, body);
    if (!r.ok) { toast('error', r.error.message); return false; }
    await reload();
    return true;
  };
  const test = async () => {
    setBusy(true);
    const r = await api.post<{ ok: boolean; detail: string }>(`/admin/providers/${p.id}/test`);
    setBusy(false);
    if (!r.ok) return toast('error', r.error.message);
    toast(r.data.ok ? 'ok' : 'error', r.data.detail);
    void reload();
  };
  const saveCredential = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const value = String(new FormData(e.currentTarget).get('value'));
    const r = await api.put<{ check: { ok: boolean; detail: string } }>(`/admin/providers/${p.id}/credentials/${editing!.name}`, { value });
    if (!r.ok) return toast('error', r.error.message);
    setEditing(null);
    toast(r.data.check.ok ? 'ok' : 'error', `Saved, encrypted. ${r.data.check.ok ? '' : 'The connection check failed: '}${r.data.check.detail}`);
    void reload();
  };
  const removeCredential = async (c: Credential) => {
    if (!confirm(`Remove the ${c.label} saved here?`)) return;
    const r = await api.delete(`/admin/providers/${p.id}/credentials/${c.name}`);
    if (!r.ok) return toast('error', r.error.message);
    void reload();
  };
  const grant = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (await patch({ [permission!]: true, permissionNote: String(f.get('note')), permissionRestrictions: String(f.get('restrictions') ?? '') })) setPermission(null);
  };
  const showHistory = async () => {
    const r = await api.get<Authorization[]>(`/admin/providers/${p.id}/authorizations`);
    if (!r.ok) return toast('error', r.error.message);
    setHistory(r.data);
  };

  // The same conditions the catalogue applies before a customer may use a model.
  const left = [
    !p.configured && 'add the key',
    !p.allowTesting && 'switch on internal testing',
    !p.models.verified && 'run one real test per model (Models page; the provider charges for it)',
    !p.allowApp && 'record the provider\u2019s written permission',
  ].filter(Boolean) as string[];

  const success = p.stats30d.requests ? Math.round((p.stats30d.succeeded / p.stats30d.requests) * 100) : null;

  return (
    <section className="card p-5">
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="heading text-xl">{p.name}</h2>
        {!p.adapter ? <Badge>No adapter yet</Badge> : p.configured ? <Badge tone="ok">Credentials set</Badge> : <Badge tone="warn">Credentials missing</Badge>}
        {p.health.circuitOpen && <Badge tone="danger">Paused after failures</Badge>}
        {!p.enabled && <Badge tone="warn">Deactivated</Badge>}
        <span className="ml-auto flex items-center gap-3">
          {p.docsUrl && <a href={p.docsUrl} target="_blank" rel="noreferrer" className="focus-ring inline-flex items-center gap-1 text-xs text-muted underline">Docs <ExternalLink className="h-3 w-3" /></a>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p.enabled} onChange={(e) => patch({ enabled: e.target.checked })} className="h-4 w-4 accent-[hsl(var(--accent))]" /> Active</label>
          <Button size="sm" variant="secondary" loading={busy} disabled={!p.adapter} onClick={test}>Test connection</Button>
        </span>
      </header>

      {p.adapter && <p className="mt-3 text-sm text-muted">{left.length ? <>Before customers can use it: {left.join('; ')}.</> : 'Open to customers for every model that is switched on, priced, licence-reviewed and tested.'}</p>}

      <dl className="mt-4 grid gap-x-8 gap-y-1 text-sm sm:grid-cols-4">
        <div><dt className="text-xs text-muted">Requests, 30 days</dt><dd className="tabular-nums">{p.stats30d.requests}{success !== null && <span className="text-muted"> · {success}% succeeded</span>}</dd></div>
        <div><dt className="text-xs text-muted">Failed</dt><dd className="tabular-nums">{p.stats30d.failed}{p.stats30d.failed > 0 && <button type="button" className="ml-2 text-xs underline" onClick={async () => { const r = await api.get<Failure[]>(`/admin/providers/${p.id}/failures`); if (r.ok) setFailures(r.data); }}>View</button>}</dd></div>
        <div><dt className="text-xs text-muted">Provider cost, 30 days</dt><dd className="tabular-nums">{usd(p.stats30d.costUsdMicros)}</dd></div>
        <div><dt className="text-xs text-muted">Models</dt><dd className="tabular-nums">{p.models.enabled} on · {p.models.verified} verified · {p.models.total} listed</dd></div>
        <div><dt className="text-xs text-muted">Last success</dt><dd>{when(p.health.lastSuccessAt)}</dd></div>
        <div><dt className="text-xs text-muted">Last failure</dt><dd title={p.health.lastError ?? undefined}>{when(p.health.lastFailureAt)}</dd></div>
        <div className="sm:col-span-2"><dt className="text-xs text-muted">Last connection test</dt><dd className="flex items-start gap-1.5">{p.health.lastCheckOk === null ? 'not tested' : <>{p.health.lastCheckOk ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />}<span>{p.health.lastCheckDetail} <span className="text-muted">({when(p.health.lastCheckedAt)})</span></span></>}</dd></div>
      </dl>

      {p.adapter && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div>
            <p className="eyebrow mb-2">Credentials</p>
            <ul className="divide-y divide-line border-y border-line text-sm">
              {p.credentials.map((c) => (
                <li key={c.name} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1">{c.label}{c.required && <span className="text-accent-strong"> *</span>}<span className="block font-mono text-xs text-muted">{c.source === 'central' ? 'managed in admin.baalvion.com (Integrations & Keys)' : c.source === 'console' ? `saved here ····${c.last4}` : c.source === 'environment' ? `from ${c.env}` : 'not set'}</span></span>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(c)}>{c.source ? 'Replace' : 'Set'}</Button>
                  {c.source === 'console' && <Button size="sm" variant="ghost" onClick={() => removeCredential(c)}>Remove</Button>}
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted">
              <label>Priority (lower first)<Input type="number" min={1} max={1000} defaultValue={p.priority} className="mt-1 h-8 w-24" onBlur={(e) => Number(e.target.value) !== p.priority && patch({ priority: Number(e.target.value) })} /></label>
              <label>Max in flight<Input type="number" min={1} max={500} defaultValue={p.maxInflight} className="mt-1 h-8 w-24" onBlur={(e) => Number(e.target.value) !== p.maxInflight && patch({ maxInflight: Number(e.target.value) })} /></label>
              <label>Timeout (ms)<Input type="number" min={1000} max={180000} step={1000} defaultValue={p.timeoutMs} className="mt-1 h-8 w-28" onBlur={(e) => Number(e.target.value) !== p.timeoutMs && patch({ timeoutMs: Number(e.target.value) })} /></label>
            </div>
            {p.rateLimitNote && <p className="mt-2 text-xs text-muted">Limits: {p.rateLimitNote}</p>}
          </div>
          <div>
            <p className="eyebrow mb-2">Permissions</p>
            <label className="mb-3 flex items-start gap-2 text-sm">
              <input type="checkbox" checked={p.allowTesting} onChange={(e) => patch({ allowTesting: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[hsl(var(--accent))]" />
              <span>Internal testing<span className="block text-xs text-muted">Staff test runs. They are billed to us by {p.name}.</span></span>
            </label>
            {p.termsSummary && <Notice tone="warn">{p.termsSummary}{p.termsUrl && <> <a href={p.termsUrl} target="_blank" rel="noreferrer" className="underline">Terms</a></>}</Notice>}
            <div className="mt-3 space-y-2 text-sm">
              {([['allowApp', 'Customers in the web app', p.allowApp], ['allowApi', 'Customers through the developer API', p.allowApi]] as const).map(([key, label, on]) => (
                <label key={key} className="flex items-center gap-2">
                  <input type="checkbox" checked={on} onChange={() => (on ? patch({ [key]: false }) : setPermission(key))} className="h-4 w-4 accent-[hsl(var(--accent))]" /> {label}
                </label>
              ))}
            </div>
            {p.permissionNote && <p className="mt-2 text-xs text-muted">Basis on record{p.permissionAt ? ` (${new Date(p.permissionAt).toLocaleDateString('en-IN')})` : ''}: {p.permissionNote}</p>}
            <button type="button" className="focus-ring mt-2 text-xs underline" onClick={showHistory}>Permission history</button>
          </div>
        </div>
      )}

      <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} title={`${p.name}: ${editing?.label ?? ''}`}>
        <form onSubmit={saveCredential} className="space-y-4">
          <Field label="Value" htmlFor="cred" hint="Stored encrypted. It cannot be read back, only replaced."><Input id="cred" name="value" type="password" autoComplete="off" required minLength={8} /></Field>
          <Button type="submit">Save</Button>
        </form>
      </Dialog>
      <Dialog open={Boolean(permission)} onClose={() => setPermission(null)} title="Record the basis for serving customers">
        <form onSubmit={grant} className="space-y-4">
          <p className="text-sm text-muted">Turning this on makes {p.name} models usable by customers. Record what allows it: who confirmed it, when, and where it is filed.</p>
          <Field label="Written basis" htmlFor="note"><Textarea id="note" name="note" required minLength={10} rows={4} /></Field>
          <Field label="Restrictions" htmlFor="restrictions" hint="Any limits the provider set: age, regions, content, volume. Leave empty if none."><Textarea id="restrictions" name="restrictions" maxLength={1000} rows={3} /></Field>
          <Button type="submit">Allow</Button>
        </form>
      </Dialog>
      <Dialog open={Boolean(history)} onClose={() => setHistory(null)} title={`${p.name}: permission history`} wide>
        <Table head={['When', 'Channel', 'Change', 'Basis', 'Restrictions']} empty={!history?.length}>
          {history?.map((a) => <tr key={`${a.channel}-${a.at}`}><Td className="text-muted">{relativeTime(a.at)}</Td><Td>{CHANNEL[a.channel]}</Td><Td>{a.granted ? 'Allowed' : 'Withdrawn'}</Td><Td>{a.note ?? ''}</Td><Td>{a.restrictions ?? ''}</Td></tr>)}
        </Table>
      </Dialog>
      <Dialog open={Boolean(failures)} onClose={() => setFailures(null)} title={`${p.name}: recent failures`} wide>
        <Table head={['When', 'Model', 'Code', 'Message']} empty={!failures?.length}>
          {failures?.map((f) => <tr key={f.jobId}><Td className="text-muted">{relativeTime(f.at)}</Td><Td>{f.modelId}</Td><Td className="font-mono text-xs">{f.code}</Td><Td>{f.message}</Td></tr>)}
        </Table>
      </Dialog>
    </section>
  );
}

export default function AdminProviders() {
  const toast = useToast();
  const { data, error, reload } = useAdmin<Provider[]>('/providers');
  const [adding, setAdding] = useState(false);

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await api.post('/admin/providers', { id: String(f.get('id')), name: String(f.get('name')), docsUrl: String(f.get('docs') || '') });
    if (!r.ok) return toast('error', Object.values(r.error.details).flat().join(' ') || r.error.message);
    setAdding(false);
    void reload();
  }

  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingState rows={4} />;
  return (
    <>
      <PageHeader eyebrow="Admin" title="Providers" description="Connections, credentials, health, cost and the permission to serve customers. Cost is what providers billed where they report it, otherwise computed from the registry price." actions={<Button variant="secondary" size="sm" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add provider</Button>} />
      <div className="space-y-5">{data.map((p) => <ProviderCard key={p.id} p={p} reload={reload} />)}</div>
      <Dialog open={adding} onClose={() => setAdding(false)} title="Add a provider">
        <form onSubmit={add} className="space-y-4">
          <Notice>This records the provider. Calling it needs an adapter in the code; until one exists it is listed as “No adapter yet”.</Notice>
          <Field label="Identifier" htmlFor="pid" hint="Lower-case letters, digits and hyphens."><Input id="pid" name="id" required pattern="[a-z0-9][a-z0-9\-]{1,39}" /></Field>
          <Field label="Name" htmlFor="pname"><Input id="pname" name="name" required maxLength={60} /></Field>
          <Field label="Documentation URL" htmlFor="pdocs"><Input id="pdocs" name="docs" type="url" placeholder="https://" /></Field>
          <Button type="submit">Add</Button>
        </form>
      </Dialog>
    </>
  );
}
