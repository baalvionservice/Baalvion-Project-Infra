'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { api } from '@/lib/api/client';
import type { Account, HashtagSet, Platform, Queue } from '@/lib/studio-types';
import { canManage, canWrite, type Workspace } from '@/lib/workspaces';
import { WorkspaceGate } from '@/components/content/workspace-gate';
import { Badge, Button, Field, Input, LoadingState, Notice, PageHeader, Select, useToast } from '@/components/ui';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function Accounts({ ws }: { ws: Workspace }) {
  const toast = useToast();
  const base = `/workspaces/${ws.id}`;
  const writer = canWrite(ws);
  const manager = canManage(ws) || ws.kind === 'personal';
  const [connecting, setConnecting] = useState<string | null>(null);
  const [platforms, setPlatforms] = useState<Platform[] | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [queues, setQueues] = useState<Queue[]>([]);
  const [sets, setSets] = useState<HashtagSet[]>([]);
  const [slots, setSlots] = useState<{ day: number; time: string }[]>([{ day: 1, time: '09:00' }]);
  const [editing, setEditing] = useState<Queue | null>(null);
  const [queueName, setQueueName] = useState('');

  const load = useCallback(async () => {
    const [p, a, q, h] = await Promise.all([
      api.get<Platform[]>(`${base}/platforms`), api.get<Account[]>(`${base}/social-accounts`),
      api.get<Queue[]>(`${base}/queues`), api.get<HashtagSet[]>(`${base}/hashtag-sets`),
    ]);
    if (p.ok) setPlatforms(p.data);
    if (a.ok) setAccounts(a.data);
    if (q.ok) setQueues(q.data);
    if (h.ok) setSets(h.data);
  }, [base]);
  useEffect(() => { void load(); }, [load]);

  const send = async (request: Promise<{ ok: boolean; error?: { message: string } }>) => {
    const r = await request;
    if (!r.ok) { toast('error', r.error!.message); return false; }
    await load();
    return true;
  };
  const submit = (handler: (f: FormData) => Promise<boolean>) => async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (await handler(new FormData(form))) form.reset();
  };

  // The person signs in on the platform's own site; we never see their password.
  async function connect(platform: string) {
    setConnecting(platform);
    const r = await api.post<{ url: string }>(`${base}/social/${platform}/connect`, {});
    if (!r.ok) { setConnecting(null); return toast('error', r.error.message); }
    window.location.assign(r.data.url);
  }

  if (!platforms) return <LoadingState rows={4} />;
  const anyOpen = platforms.some((p) => p.connectable);
  const editQueue = (q: Queue | null) => {
    setEditing(q);
    setQueueName(q?.name ?? '');
    setSlots(q ? q.slots : [{ day: 1, time: '09:00' }]);
  };
  const name = (id: string) => platforms.find((p) => p.id === id)?.name ?? id;

  return (
    <>
      <PageHeader eyebrow="Social studio" title="Accounts and queues" description="The accounts you publish to, your posting times and hashtag sets." />
      <Notice>
        {anyOpen ? 'Connected accounts are published to automatically at the scheduled time. You sign in on the platform’s own page; we never ask for a social media password.'
          : 'Connecting accounts is not available yet. We will use each platform’s official sign-in when it is; we will never ask for a social media password. Listing a handle here only helps you organise.'}
      </Notice>

      <section className="card mt-6 p-5">
        <h2 className="heading text-lg">Platforms</h2>
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {platforms.map((p) => {
            const mine = accounts.filter((a) => a.platform === p.id);
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                <span className="w-36 font-medium">{p.name}</span>
                <span className="flex min-w-0 flex-1 flex-wrap gap-2">
                  {mine.map((a) => (
                    <span key={a.id} className="inline-flex flex-wrap items-center gap-1.5 border border-line px-2 py-1 text-xs">@{a.handle}
                      {a.connection === 'connected' && <Badge tone="ok">Connected</Badge>}
                      {a.connection === 'needs_reconnect' && <Badge tone="warn">Reconnect</Badge>}
                      {a.connection && manager && (
                        <button type="button" onClick={() => confirm(`Disconnect @${a.handle}? Scheduled posts for it will be handed back to you to publish.`) && send(api.post(`${base}/social-accounts/${a.id}/disconnect`, {}))} className="focus-ring text-muted underline hover:text-foreground">Disconnect</button>
                      )}
                      {!a.connection && writer && <button type="button" aria-label={`Remove ${a.handle}`} onClick={() => send(api.delete(`${base}/social-accounts/${a.id}`))} className="focus-ring text-muted hover:text-foreground"><X className="h-3 w-3" /></button>}
                    </span>
                  ))}
                </span>
                {p.connectable && manager ? <Button size="sm" variant="secondary" loading={connecting === p.id} onClick={() => connect(p.id)}>{mine.some((a) => a.connection) ? 'Add or reconnect' : 'Connect'}</Button>
                  : p.connectable ? <span className="text-xs text-muted">An owner or admin can connect</span> : <Badge>Publish by hand</Badge>}
              </li>
            );
          })}
        </ul>
        {writer && (
          <form onSubmit={submit((f) => send(api.post(`${base}/social-accounts`, { platform: String(f.get('platform')), handle: String(f.get('handle')) })))} className="mt-4 flex flex-wrap items-end gap-2">
            <Field label="Platform" htmlFor="a-p"><Select id="a-p" name="platform" className="w-44">{platforms.map((p) => <option key={p.id} value={p.id}>{name(p.id)}</option>)}</Select></Field>
            <Field label="Handle" htmlFor="a-h"><Input id="a-h" name="handle" required maxLength={100} placeholder="@yourbrand" /></Field>
            <Button type="submit" variant="secondary">List account</Button>
          </form>
        )}
      </section>

      <section id="queues" className="card mt-6 p-5">
        <h2 className="heading text-lg">Publishing queues</h2>
        <p className="mt-1 text-sm text-muted">Times are in the workspace time zone, {ws.timezone}.</p>
        <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
          {queues.length === 0 && <li className="py-3 text-muted">No queues yet.</li>}
          {queues.map((q) => (
            <li key={q.id} className="flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1"><span className="font-medium">{q.name}</span><span className="block text-muted">{q.slots.map((s) => `${DAYS[s.day]!.slice(0, 3)} ${s.time}`).join(', ')}</span></span>
              {writer && <Button size="sm" variant="ghost" onClick={() => editQueue(q)}>Edit</Button>}
              {writer && <Button size="sm" variant="ghost" aria-label={`Delete ${q.name}`} onClick={() => confirm(`Delete the queue ${q.name}? Posts already scheduled keep their time.`) && send(api.delete(`${base}/queues/${q.id}`))}><Trash2 className="h-4 w-4" /></Button>}
            </li>
          ))}
        </ul>
        {writer && (
          <form onSubmit={(e) => { e.preventDefault(); void send(editing ? api.put(`${base}/queues/${editing.id}`, { name: queueName, slots }) : api.post(`${base}/queues`, { name: queueName, slots })).then((ok) => ok && editQueue(null)); }} className="mt-4 space-y-3">
            <Field label={editing ? `Editing ${editing.name}` : 'New queue'} htmlFor="q-name" hint={editing ? 'Posts already scheduled keep their time.' : undefined}><Input id="q-name" value={queueName} onChange={(e) => setQueueName(e.target.value)} required maxLength={80} placeholder="Weekday mornings" className="max-w-sm" /></Field>
            {slots.map((s, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <Select aria-label="Day" value={s.day} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, day: Number(e.target.value) } : x)))} className="h-9 w-40">{DAYS.map((d, n) => <option key={d} value={n}>{d}</option>)}</Select>
                <input type="time" aria-label="Time" required value={s.time} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, time: e.target.value } : x)))} className="focus-ring h-9 border border-line-strong bg-surface px-2 text-sm" />
                {slots.length > 1 && <Button type="button" size="sm" variant="ghost" aria-label="Remove time" onClick={() => setSlots(slots.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>}
              </div>
            ))}
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setSlots([...slots, { day: 1, time: '17:00' }])}><Plus className="h-4 w-4" /> Add a time</Button>
              <Button type="submit" size="sm" variant="secondary">{editing ? 'Save queue' : 'Create queue'}</Button>
              {editing && <Button type="button" size="sm" variant="ghost" onClick={() => editQueue(null)}>Cancel</Button>}
            </div>
          </form>
        )}
      </section>

      <section className="card mt-6 p-5">
        <h2 className="heading text-lg">Hashtag sets</h2>
        <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
          {sets.length === 0 && <li className="py-3 text-muted">No sets yet.</li>}
          {sets.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1"><span className="font-medium">{s.name}</span><span className="block break-words text-muted">{s.tags.map((t) => `#${t}`).join(' ')}</span></span>
              {writer && <Button size="sm" variant="ghost" aria-label={`Delete ${s.name}`} onClick={() => send(api.delete(`${base}/hashtag-sets/${s.id}`))}><Trash2 className="h-4 w-4" /></Button>}
            </li>
          ))}
        </ul>
        {writer && (
          <form onSubmit={submit((f) => send(api.post(`${base}/hashtag-sets`, { name: String(f.get('name')), tags: String(f.get('tags')).split(/[\s,]+/).filter(Boolean) })))} className="mt-4 flex flex-wrap items-end gap-2">
            <Field label="Name" htmlFor="h-n"><Input id="h-n" name="name" required maxLength={60} /></Field>
            <Field label="Hashtags" htmlFor="h-t" className="min-w-[14rem] flex-1"><Input id="h-t" name="tags" required placeholder="coffee roastery smallbusiness" /></Field>
            <Button type="submit" variant="secondary">Save set</Button>
          </form>
        )}
      </section>
    </>
  );
}

export default function AccountsPage() {
  return <WorkspaceGate>{(ws) => <Accounts ws={ws} />}</WorkspaceGate>;
}
