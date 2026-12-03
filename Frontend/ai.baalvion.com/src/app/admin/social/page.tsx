'use client';

import { useState } from 'react';
import { api } from '@/lib/api/client';
import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td } from '@/components/admin/table';
import { relativeTime } from '@/lib/format';
import { Badge, Button, ErrorState, Field, Input, LoadingState, Notice, PageHeader, useToast } from '@/components/ui';

interface PlatformRow {
  platform: string; name: string; enabled: boolean; allowTesting: boolean; approvalNote: string | null; configured: boolean; connections: number; needReconnect: number;
  credentials: { name: 'client_id' | 'client_secret'; set: boolean; source: string | null; env: string }[]; scopes: string[]; redirectUri: string;
}
interface Operations { publishing: number; events: { id: number; platform: string; outcome: string; detail: string | null; at: string; workspace: string }[] }

const LABEL = { client_id: 'Client / app id', client_secret: 'Client / app secret' } as const;

function Card({ p, reload }: { p: PlatformRow; reload: () => Promise<void> }) {
  const toast = useToast();
  const [note, setNote] = useState(p.approvalNote ?? '');
  const send = async (request: Promise<{ ok: boolean; error?: { message: string } }>, done: string) => {
    const r = await request;
    if (!r.ok) return toast('error', r.error!.message);
    toast('ok', done);
    await reload();
  };
  const saveKey = async (e: React.FormEvent<HTMLFormElement>, name: string) => {
    e.preventDefault();
    const form = e.currentTarget;
    const value = String(new FormData(form).get('value') ?? '').trim();
    if (!value) return;
    await send(api.put(`/admin/social/${p.platform}/credential`, { name, value }), 'Saved');
    form.reset();
  };
  return (
    <section className="card space-y-4 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="heading text-lg">{p.name}</h2>
        <Badge tone={p.enabled ? 'ok' : 'neutral'}>{p.enabled ? 'Open to customers' : 'Closed'}</Badge>
        {!p.configured && <Badge tone="warn">Keys missing</Badge>}
        <span className="ml-auto text-xs text-muted">{p.connections} connected{p.needReconnect ? `, ${p.needReconnect} need reconnecting` : ''}</span>
      </div>
      <p className="text-xs text-muted">Register this redirect address with {p.name}: <code className="break-all">{p.redirectUri}</code>. Permissions asked for: {p.scopes.join(', ')}.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {p.credentials.map((c) => (
          <form key={c.name} onSubmit={(e) => saveKey(e, c.name)} className="flex items-end gap-2">
            <Field label={LABEL[c.name]} htmlFor={`${p.platform}-${c.name}`} hint={c.set ? `Set in the ${c.source}. Typing a new value replaces it.` : `Not set. Or put ${c.env} in the server environment.`} className="min-w-0 flex-1">
              <Input id={`${p.platform}-${c.name}`} name="value" type="password" autoComplete="off" maxLength={500} />
            </Field>
            <Button type="submit" size="sm" variant="secondary" className="mb-5">Save</Button>
          </form>
        ))}
      </div>
      <Field label="Platform approval on record" htmlFor={`${p.platform}-note`} hint="App review reference and date. Needed before opening to customers.">
        <Input id={`${p.platform}-note`} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={p.allowTesting} onChange={(e) => send(api.patch(`/admin/social/${p.platform}`, { allowTesting: e.target.checked }), 'Saved')} /> Staff may connect for testing</label>
        <Button size="sm" variant="ghost" disabled={note === (p.approvalNote ?? '')} onClick={() => send(api.patch(`/admin/social/${p.platform}`, { approvalNote: note || null }), 'Note saved')}>Save note</Button>
        <Button size="sm" variant={p.enabled ? 'danger' : 'primary'} onClick={() => send(api.patch(`/admin/social/${p.platform}`, { enabled: !p.enabled, approvalNote: note || null }), p.enabled ? 'Closed' : 'Open to customers')}>{p.enabled ? 'Close to customers' : 'Open to customers'}</Button>
      </div>
    </section>
  );
}

export default function AdminSocial() {
  const { data, error, reload } = useAdmin<PlatformRow[]>('/social');
  const ops = useAdmin<Operations>('/social/operations');
  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingState rows={4} />;
  return (
    <>
      <PageHeader eyebrow="Admin" title="Social platforms" />
      <Notice>Nothing has been tried against a real platform yet. For each one: create the app on the platform, save its keys here, allow testing, connect your own account and publish a test post, then apply for the platform&apos;s review.</Notice>
      <div className="mt-5 space-y-5">{data.map((p) => <Card key={p.platform} p={p} reload={reload} />)}</div>
      <h2 className="heading mb-3 mt-8 text-lg">Publishing activity</h2>
      <p className="mb-3 text-sm text-muted">{ops.data ? `${ops.data.publishing} waiting to be sent.` : ''}</p>
      <Table head={['When', 'Workspace', 'Platform', 'Outcome', 'Detail']} empty={!ops.data?.events.length}>
        {ops.data?.events.map((e) => (
          <tr key={e.id}><Td className="whitespace-nowrap">{relativeTime(e.at)}</Td><Td>{e.workspace}</Td><Td className="capitalize">{e.platform}</Td><Td>{e.outcome}</Td><Td className="max-w-md break-words text-muted">{e.detail ?? '—'}</Td></tr>
        ))}
      </Table>
    </>
  );
}
