'use client';

import Link from 'next/link';
import { api } from '@/lib/api/client';
import { useAdmin } from '@/components/admin/use-admin';
import { relativeTime } from '@/lib/format';
import { Badge, Button, ErrorState, Field, Input, LoadingState, PageHeader, useToast } from '@/components/ui';

interface Summary { days: number; openFlags: number; byKind: { kind: string; severity: string; n: number }[]; topUsers: { userId: string; events: number }[] }
interface Flag { id: number; userId: string; kind: 'review' | 'free_grant_hold'; reason: string; at: string; userStatus: string }
interface Ev { id: number; userId: string | null; kind: string; severity: 'info' | 'warn' | 'block'; detail: Record<string, unknown>; at: string }
interface Limits { free: { daily: number; monthly: number }; paid: { daily: number; monthly: number } }
interface Settings { generation_limits: Limits; abuse_ip_trusted: boolean; abuse_signup_flag_per_ip_day: number; abuse_signup_hold_per_ip_day: number }
interface Health { seenClientIp?: string; clientIpUsed?: string }

const TONE = { info: 'neutral', warn: 'warn', block: 'danger' } as const;
const LABEL: Record<string, string> = {
  limit_daily: 'Daily limit reached', limit_monthly: 'Monthly limit reached', active_jobs_cap: 'Too many running at once', rate_limited: 'Rate limited',
  suspended_attempt: 'Suspended account tried to sign in', signup_cluster: 'Many new accounts, one network', free_grant_held: 'Free credits held',
  free_grant_hold_skipped: 'Free credits would be held (address not confirmed)', ip_unreliable: 'Visitor address looks like a proxy',
};

function Flags() {
  const toast = useToast();
  const { data, error, reload } = useAdmin<Flag[]>('/abuse/flags');
  async function decide(f: Flag, action: 'release' | 'dismiss' | 'suspend') {
    const reason = prompt(action === 'suspend' ? 'Why is this account being suspended? It cannot sign in until you re-activate it. (logged)' : action === 'release' ? 'Why is this account fine? Held free credits are then granted. (logged)' : 'Why is this flag being dismissed? (logged)');
    if (!reason) return;
    const r = await api.post(`/admin/abuse/flags/${f.id}/resolve`, { action, reason });
    if (!r.ok) return toast('error', r.error.status === 403 ? 'Only an admin can decide flags.' : r.error.message);
    toast('ok', 'Done');
    void reload();
  }
  return (
    <section className="mb-10">
      <h2 className="heading mb-3 text-lg">Waiting for a decision</h2>
      {error ? <ErrorState message={error} /> : !data ? <LoadingState rows={2} /> : data.length === 0 ? <p className="text-sm text-muted">Nothing is waiting.</p> : (
        <ul className="divide-y divide-line border-y border-line">
          {data.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-4 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <p>{f.reason}</p>
                <p className="text-xs text-muted">{f.kind === 'free_grant_hold' ? 'Free credits held' : 'Review'} · {relativeTime(f.at)} · <Link href={`/admin/users/${f.userId}`} className="underline underline-offset-2">{f.userId.slice(0, 8)}</Link> · {f.userStatus.toLowerCase()}</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => decide(f, 'release')}>Looks fine</Button>
              <Button size="sm" variant="ghost" onClick={() => decide(f, 'dismiss')}>Dismiss</Button>
              <Button size="sm" variant="danger" onClick={() => decide(f, 'suspend')}>Suspend</Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Events() {
  const { data, error } = useAdmin<Ev[]>('/abuse/events');
  return (
    <section className="mb-10">
      <h2 className="heading mb-3 text-lg">Recent events</h2>
      {error ? <ErrorState message={error} /> : !data ? <LoadingState rows={3} /> : data.length === 0 ? <p className="text-sm text-muted">No events yet.</p> : (
        <ul className="divide-y divide-line border-y border-line">
          {data.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
              <Badge tone={TONE[e.severity]}>{e.severity}</Badge>
              <span className="min-w-0 flex-1">{LABEL[e.kind] ?? e.kind}{Object.keys(e.detail).length ? <span className="text-xs text-muted"> · {Object.entries(e.detail).map(([k, v]) => `${k}: ${String(v)}`).join(', ')}</span> : null}</span>
              {e.userId && <Link href={`/admin/users/${e.userId}`} className="text-xs underline underline-offset-2">{e.userId.slice(0, 8)}</Link>}
              <span className="text-xs text-muted">{relativeTime(e.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function LimitsForm() {
  const toast = useToast();
  const { data, error, reload } = useAdmin<Settings>('/settings');
  const { data: health } = useAdmin<Health>('/health');
  if (error) return null; // not an admin: the section is simply absent
  if (!data) return null;
  const save = async (patch: Partial<Settings>) => {
    const r = await api.patch('/admin/settings', patch);
    if (!r.ok) return toast('error', r.error.message);
    toast('ok', 'Saved');
    void reload();
  };
  const set = (plan: 'free' | 'paid', field: 'daily' | 'monthly', value: number) => save({ generation_limits: { ...data.generation_limits, [plan]: { ...data.generation_limits[plan], [field]: value } } });
  return (
    <section className="mb-10">
      <h2 className="heading mb-3 text-lg">Limits</h2>
      <p className="mb-4 max-w-2xl text-sm text-muted">Generations a person may start per day and per month (UTC). Failed and cancelled ones do not count. 0 means no limit. &ldquo;Paid&rdquo; is anyone with a plan or purchased credits.</p>
      <div className="card grid gap-4 p-6 sm:grid-cols-4">
        {(['free', 'paid'] as const).flatMap((plan) => (['daily', 'monthly'] as const).map((field) => (
          <Field key={`${plan}${field}`} label={`${plan === 'free' ? 'Free' : 'Paid'}, per ${field === 'daily' ? 'day' : 'month'}`} htmlFor={`${plan}-${field}`}>
            <Input id={`${plan}-${field}`} type="number" min={0} defaultValue={data.generation_limits[plan][field]} onBlur={(e) => { const v = Number(e.target.value); if (Number.isInteger(v) && v >= 0 && v !== data.generation_limits[plan][field]) void set(plan, field, v); }} />
          </Field>
        )))}
      </div>
      <label className="card mt-4 flex items-center justify-between gap-6 p-6">
        <span>
          <span className="heading block text-base">Hold free credits for crowded networks</span>
          <span className="text-sm text-muted">When {data.abuse_signup_hold_per_ip_day} or more accounts appear from one network in a day, hold the newest one&apos;s free credits until you review it. Turn on only after checking that the address below is a visitor&apos;s, not a server&apos;s. Until then such accounts are only flagged.</span>
          <span className="mt-1 block text-xs text-muted">Address the service sees for you: {health?.clientIpUsed ?? '…'} (raw: {health?.seenClientIp ?? '…'})</span>
        </span>
        <input type="checkbox" checked={data.abuse_ip_trusted} onChange={(e) => save({ abuse_ip_trusted: e.target.checked })} className="h-5 w-5 shrink-0 accent-[hsl(var(--accent))]" />
      </label>
    </section>
  );
}

export default function AdminAbuse() {
  const { data, error } = useAdmin<Summary>('/abuse/summary?days=7');
  return (
    <>
      <PageHeader eyebrow="Admin" title="Abuse controls" description="Limits, repeated sign-ups and unusual use. Nothing here blocks anyone automatically except the generation limits; the rest is for you to review. Suspend a person from here or from their user page." />
      {error ? <ErrorState message={error} /> : !data ? <LoadingState rows={2} /> : (
        <div className="mb-10 flex flex-wrap gap-3">
          <Badge tone={data.openFlags ? 'warn' : 'ok'}>{data.openFlags} waiting</Badge>
          {data.byKind.map((r) => <Badge key={`${r.kind}${r.severity}`} tone={TONE[r.severity as keyof typeof TONE] ?? 'neutral'}>{LABEL[r.kind] ?? r.kind}: {r.n}</Badge>)}
          {data.byKind.length === 0 && <span className="text-sm text-muted">No events in the last {data.days} days.</span>}
        </div>
      )}
      <Flags />
      <LimitsForm />
      <Events />
    </>
  );
}
