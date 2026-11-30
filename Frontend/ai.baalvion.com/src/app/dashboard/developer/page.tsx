'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Copy, KeyRound, Plus, Trash2, Webhook } from 'lucide-react';
import { api } from '@/lib/api/client';
import { date, relativeTime } from '@/lib/format';
import { Badge, Button, Dialog, EmptyState, ErrorState, Field, Input, LoadingState, Notice, PageHeader, Stat, useToast } from '@/components/ui';

interface Key { id: string; name: string; prefix: string; scopes: string[]; monthlyCreditLimit: number | null; usedThisMonth: number; rateLimitPerMin: number; lastUsedAt: string | null; createdAt: string; revokedAt: string | null }
interface Hook { id: string; url: string; createdAt: string }
interface Usage { daily: { day: string; requests: number; errors: number }[]; recent: { method: string; path: string; status: number; durationMs: number; keyName: string; at: string }[]; creditsUsed: number }

function Secret({ label, value, onDone }: { label: string; value: string; onDone: () => void }) {
  const toast = useToast();
  return (
    <div className="space-y-4">
      <Notice tone="warn">Copy this {label} now. For your security it will not be shown again.</Notice>
      <div className="flex gap-2">
        <code className="flex-1 overflow-x-auto rounded-[3px] border border-line bg-surface-2 px-3 py-2.5 font-mono text-xs">{value}</code>
        <Button variant="secondary" onClick={() => { void navigator.clipboard.writeText(value); toast('ok', 'Copied'); }}><Copy className="h-4 w-4" /> Copy</Button>
      </div>
      <Button onClick={onDone}>I have saved it</Button>
    </div>
  );
}

const SCOPES: [string, string, string][] = [
  ['generate', 'Generate', 'Models, generations, uploads and writing.'],
  ['content', 'Content', 'Teams, library, brands, drafts and figures.'],
  ['publish', 'Publish', 'Schedule posts, which can make them public.'],
  ['workflows', 'Workflows', 'Read and run workflows.'],
];

function KeyRules({ value }: { value?: Key }) {
  return (
    <>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">This key may</legend>
        {SCOPES.map(([id, label, hint]) => (
          <label key={id} className="flex items-start gap-2 py-1 text-sm">
            <input type="checkbox" name="scope" value={id} defaultChecked={value ? value.scopes.includes(id) : id === 'generate'} className="mt-0.5 h-4 w-4" />
            <span><span className="font-medium">{label}</span> <span className="text-muted">{hint}</span></span>
          </label>
        ))}
      </fieldset>
      <Field label="Most it may spend each month (credits)" htmlFor="kl" hint="Empty means no limit beyond your balance."><Input id="kl" name="limit" type="number" min={0} defaultValue={value?.monthlyCreditLimit ?? ''} /></Field>
    </>
  );
}

const rulesFrom = (f: FormData) => ({ scopes: f.getAll('scope').map(String), monthlyCreditLimit: f.get('limit') === '' ? null : Number(f.get('limit')) });

export default function DeveloperPage() {
  const toast = useToast();
  const [keys, setKeys] = useState<Key[] | null>(null);
  const [hooks, setHooks] = useState<Hook[]>([]);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'key' | 'hook' | null>(null);
  const [secret, setSecret] = useState<{ label: string; value: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Key | null>(null);

  const load = useCallback(async () => {
    const [k, h, u] = await Promise.all([api.get<Key[]>('/developer/keys'), api.get<Hook[]>('/developer/webhooks'), api.get<Usage>('/developer/usage')]);
    if (!k.ok) return setError(k.error.message);
    setKeys(k.data);
    if (h.ok) setHooks(h.data);
    if (u.ok) setUsage(u.data);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function createKey(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const rules = rulesFrom(f);
    if (!rules.scopes.length) return toast('error', 'Choose at least one permission.');
    setBusy(true);
    const r = await api.post<Key & { key: string }>('/developer/keys', { name: String(f.get('name')), ...rules });
    setBusy(false);
    if (!r.ok) return toast('error', r.error.message);
    setSecret({ label: 'API key', value: r.data.key });
    void load();
  }

  async function saveKey(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const rules = rulesFrom(new FormData(e.currentTarget));
    if (!rules.scopes.length) return toast('error', 'Choose at least one permission.');
    const r = await api.patch(`/developer/keys/${editing!.id}`, rules);
    if (!r.ok) return toast('error', r.error.message);
    setEditing(null);
    toast('ok', 'Saved');
    void load();
  }

  async function createHook(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const r = await api.post<Hook & { secret: string }>('/developer/webhooks', { url: String(new FormData(e.currentTarget).get('url')) });
    setBusy(false);
    if (!r.ok) return toast('error', r.error.message);
    setSecret({ label: 'signing secret', value: r.data.secret });
    void load();
  }

  async function revoke(k: Key) {
    if (!confirm(`Revoke "${k.name}"? Anything using it will stop working immediately.`)) return;
    const r = await api.delete(`/developer/keys/${k.id}`);
    if (!r.ok) return toast('error', r.error.message);
    void load();
  }

  async function removeHook(h: Hook) {
    if (!confirm('Stop sending events to this URL?')) return;
    const r = await api.delete(`/developer/webhooks/${h.id}`);
    if (!r.ok) return toast('error', r.error.message);
    void load();
  }

  const closeDialog = () => { setDialog(null); setSecret(null); };
  const totals = usage?.daily.reduce((a, d) => ({ req: a.req + d.requests, err: a.err + d.errors }), { req: 0, err: 0 });

  return (
    <>
      <PageHeader eyebrow="Developer API" title="API keys and usage" description={<>Call every model from your own code. See the <Link href="/docs" className="text-foreground underline underline-offset-2">API documentation</Link>.</>} actions={<Button onClick={() => setDialog('key')}><Plus className="h-4 w-4" /> New key</Button>} />
      {error ? <ErrorState message={error} /> : !keys ? <LoadingState rows={3} /> : (
        <div className="space-y-10">
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Requests, 30 days" value={(totals?.req ?? 0).toLocaleString('en-IN')} />
            <Stat label="Errors, 30 days" value={(totals?.err ?? 0).toLocaleString('en-IN')} />
            <Stat label="Credits via API, 30 days" value={(usage?.creditsUsed ?? 0).toLocaleString('en-IN')} />
          </div>

          <section>
            <h2 className="heading mb-3 text-lg">Keys</h2>
            {keys.length === 0 ? <EmptyState icon={<KeyRound className="h-5 w-5" />} title="No API keys" body="Create a key to start calling the API." action={<Button size="sm" onClick={() => setDialog('key')}>Create a key</Button>} /> : (
              <ul className="divide-y divide-line rounded-card border border-line">
                {keys.map((k) => (
                  <li key={k.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                    <KeyRound className="h-4 w-4 text-muted" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{k.name} {k.revokedAt && <Badge tone="danger">Revoked</Badge>}</p>
                      <p className="font-mono text-xs text-muted">{k.prefix}… · created {date(k.createdAt)} · {k.lastUsedAt ? `last used ${relativeTime(k.lastUsedAt)}` : 'never used'} · {k.rateLimitPerMin}/min</p>
                      <p className="text-xs text-muted">May: {k.scopes.join(', ')} · {k.usedThisMonth.toLocaleString('en-IN')} credits this month{k.monthlyCreditLimit === null ? '' : ` of ${k.monthlyCreditLimit.toLocaleString('en-IN')}`}</p>
                    </div>
                    {!k.revokedAt && <Button variant="ghost" size="sm" onClick={() => setEditing(k)}>Change</Button>}
                    {!k.revokedAt && <Button variant="ghost" size="sm" onClick={() => revoke(k)}><Trash2 className="h-4 w-4" /> Revoke</Button>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between"><h2 className="heading text-lg">Webhooks</h2><Button variant="secondary" size="sm" onClick={() => setDialog('hook')}><Plus className="h-4 w-4" /> Add endpoint</Button></div>
            {hooks.length === 0 ? <p className="text-sm text-muted">No endpoints. Add one to be told when API generations finish.</p> : (
              <ul className="divide-y divide-line rounded-card border border-line">
                {hooks.map((h) => (
                  <li key={h.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                    <Webhook className="h-4 w-4 text-muted" aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-mono text-xs">{h.url}</span>
                    <Button variant="ghost" size="sm" onClick={() => removeHook(h)}><Trash2 className="h-4 w-4" /></Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {usage && usage.recent.length > 0 && (
            <section>
              <h2 className="heading mb-3 text-lg">Recent requests</h2>
              <div className="overflow-x-auto rounded-card border border-line">
                <table className="w-full text-left font-mono text-xs">
                  <tbody className="divide-y divide-line">
                    {usage.recent.map((r, i) => (
                      <tr key={i}>
                        <td className="px-4 py-2 text-muted">{relativeTime(r.at)}</td>
                        <td className="px-4 py-2">{r.method} {r.path}</td>
                        <td className={`px-4 py-2 ${r.status >= 400 ? 'text-danger' : 'text-ok'}`}>{r.status}</td>
                        <td className="px-4 py-2 text-muted">{r.durationMs} ms</td>
                        <td className="px-4 py-2 text-muted">{r.keyName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      <Dialog open={dialog === 'key'} onClose={closeDialog} title={secret ? 'Your new API key' : 'Create an API key'}>
        {secret ? <Secret label={secret.label} value={secret.value} onDone={closeDialog} /> : (
          <form onSubmit={createKey} className="space-y-4">
            <Field label="Name" htmlFor="kn" hint="Something to recognise it by, like the app or server that uses it."><Input id="kn" name="name" required maxLength={80} /></Field>
            <KeyRules />
            <Button type="submit" loading={busy}>Create key</Button>
          </form>
        )}
      </Dialog>
      <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} title={`Change ${editing?.name ?? 'key'}`}>
        {editing && <form key={editing.id} onSubmit={saveKey} className="space-y-4"><KeyRules value={editing} /><Button type="submit">Save</Button></form>}
      </Dialog>
      <Dialog open={dialog === 'hook'} onClose={closeDialog} title={secret ? 'Endpoint added' : 'Add a webhook endpoint'}>
        {secret ? <Secret label={secret.label} value={secret.value} onDone={closeDialog} /> : (
          <form onSubmit={createHook} className="space-y-4">
            <Field label="HTTPS URL" htmlFor="hu" hint="Must be a public https address."><Input id="hu" name="url" type="url" required placeholder="https://example.com/baalvion-webhook" /></Field>
            <Button type="submit" loading={busy}>Add endpoint</Button>
          </form>
        )}
      </Dialog>
    </>
  );
}
