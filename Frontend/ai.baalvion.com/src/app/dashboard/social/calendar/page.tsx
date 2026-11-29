'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api, qs } from '@/lib/api/client';
import { STATUS_LABEL, type Post, type PostStatus, type Queue } from '@/lib/studio-types';
import { canWrite, type Workspace } from '@/lib/workspaces';
import { WorkspaceGate } from '@/components/content/workspace-gate';
import { Button, ButtonLink, ErrorState, LoadingState, PageHeader, Select, cn, useToast } from '@/components/ui';

const DOT: Record<PostStatus, string> = { draft: 'bg-muted', scheduled: 'bg-iris', due: 'bg-warn', published: 'bg-ok', failed: 'bg-danger', canceled: 'bg-muted' };
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

function Calendar({ ws }: { ws: Workspace }) {
  const toast = useToast();
  const base = `/workspaces/${ws.id}`;
  const writer = canWrite(ws);
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [drafts, setDrafts] = useState<Post[]>([]);
  const [queues, setQueues] = useState<Queue[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);

  // Six weeks, starting on the Sunday on or before the first of the month.
  const days = useMemo(() => {
    const start = new Date(month);
    start.setDate(1 - start.getDay());
    return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [month]);

  const load = useCallback(async () => {
    const from = days[0]!.toISOString();
    const to = new Date(days[41]!.getTime() + 86_400_000).toISOString();
    const [a, b, c] = await Promise.all([
      api.get<Post[]>(`${base}/posts${qs({ from, to, status, limit: 200 })}`),
      api.get<Post[]>(`${base}/posts?status=draft&limit=50`),
      api.get<Queue[]>(`${base}/queues`),
    ]);
    if (a.ok) setPosts(a.data); else setError(a.error.message);
    if (b.ok) setDrafts(b.data);
    if (c.ok) setQueues(c.data);
  }, [base, days, status]);
  useEffect(() => { void load(); }, [load]);

  const byDay = useMemo(() => {
    const map = new Map<string, Post[]>();
    for (const p of posts ?? []) {
      if (!p.scheduledAt) continue;
      const k = dayKey(new Date(p.scheduledAt));
      map.set(k, [...(map.get(k) ?? []), p]);
    }
    return map;
  }, [posts]);

  // Dropping on a day keeps the time of day; a draft gets 09:00.
  async function drop(day: Date) {
    const post = [...(posts ?? []), ...drafts].find((p) => p.id === dragging);
    setDragging(null);
    if (!post || post.status === 'published') return;
    const was = post.scheduledAt ? new Date(post.scheduledAt) : null;
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), was?.getHours() ?? 9, was?.getMinutes() ?? 0);
    const r = await api.post(`${base}/posts/${post.id}/schedule`, { at: at.toISOString() });
    if (!r.ok) return toast('error', [r.error.message, ...(Object.values(r.error.details).flat() as string[])].join(' '));
    toast('ok', `Scheduled for ${at.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`);
    void load();
  }

  const today = dayKey(new Date());
  const shift = (n: number) => { setPosts(null); setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1)); };
  const chip = (p: Post) => (
    <Link key={p.id} href={`/dashboard/social/posts/${p.id}`} draggable={writer && p.status !== 'published'} onDragStart={() => setDragging(p.id)}
      className="focus-ring flex items-center gap-1.5 border border-line bg-surface px-1.5 py-1 text-xs hover:border-line-strong" title={`${p.title} · ${STATUS_LABEL[p.status]}`}>
      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT[p.status])} aria-hidden />
      <span className="min-w-0 flex-1 truncate">{p.scheduledAt ? `${time(p.scheduledAt)} ` : ''}{p.title}</span>
      <span className="sr-only">{STATUS_LABEL[p.status]}</span>
    </Link>
  );

  return (
    <>
      <PageHeader eyebrow="Social studio" title="Calendar" description={writer ? 'Drag a post to another day to reschedule it.' : 'What is planned and what has gone out.'}
        actions={writer ? <ButtonLink href="/dashboard/social/posts/new">New post</ButtonLink> : undefined} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" aria-label="Previous month" onClick={() => shift(-1)}><ChevronLeft className="h-4 w-4" /></Button>
        <p className="heading w-44 text-center text-lg">{month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</p>
        <Button variant="secondary" size="sm" aria-label="Next month" onClick={() => shift(1)}><ChevronRight className="h-4 w-4" /></Button>
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 w-44">
          <option value="">Every status</option>
          {(['scheduled', 'due', 'published', 'failed'] as PostStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </Select>
        <p className="ml-auto flex flex-wrap gap-3 text-xs text-muted">
          {(['scheduled', 'due', 'published', 'failed'] as PostStatus[]).map((s) => <span key={s} className="flex items-center gap-1"><span className={cn('h-2 w-2 rounded-full', DOT[s])} />{STATUS_LABEL[s]}</span>)}
        </p>
      </div>
      {error ? <ErrorState message={error} /> : !posts ? <LoadingState rows={5} /> : (
        <>
          <div className="hidden grid-cols-7 border-l border-t border-line md:grid">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="eyebrow border-b border-r border-line px-2 py-1.5">{d}</div>)}
            {days.map((d) => (
              <div key={d.toISOString()} onDragOver={(e) => writer && e.preventDefault()} onDrop={(e) => { e.preventDefault(); void drop(d); }}
                className={cn('min-h-[6.5rem] min-w-0 space-y-1 border-b border-r border-line p-1.5', d.getMonth() !== month.getMonth() && 'bg-surface-2/60 text-muted')}>
                <p className={cn('text-xs tabular-nums', dayKey(d) === today && 'inline-block bg-accent px-1.5 text-on-accent')}>{d.getDate()}</p>
                {byDay.get(dayKey(d))?.map(chip)}
              </div>
            ))}
          </div>
          {/* A seven-column grid is unreadable on a phone: list the days that have posts. */}
          <ul className="space-y-3 md:hidden">
            {days.filter((d) => byDay.has(dayKey(d))).map((d) => (
              <li key={d.toISOString()}>
                <p className="eyebrow mb-1">{d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</p>
                <div className="space-y-1">{byDay.get(dayKey(d))!.map(chip)}</div>
              </li>
            ))}
            {byDay.size === 0 && <li className="text-sm text-muted">Nothing scheduled in these weeks.</li>}
          </ul>
          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <section className="card p-5">
              <h2 className="heading text-base">Unscheduled drafts</h2>
              <div className="mt-3 max-h-64 space-y-1 overflow-y-auto">{drafts.length ? drafts.map(chip) : <p className="text-sm text-muted">No drafts waiting.</p>}</div>
            </section>
            <section className="card p-5">
              <div className="flex items-center justify-between"><h2 className="heading text-base">Queues</h2><Link href="/dashboard/social/accounts#queues" className="text-sm text-muted underline">Manage</Link></div>
              {queues.length === 0 ? <p className="mt-3 text-sm text-muted">No queues. A queue gives each new post the next free time slot.</p> : (
                <ul className="mt-3 space-y-3 text-sm">
                  {queues.map((q) => <li key={q.id}><p className="font-medium">{q.name}</p><p className="text-muted">Next slots: {q.next.map((n) => new Date(n).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })).join(' · ')}</p></li>)}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}

export default function CalendarPage() {
  return <WorkspaceGate>{(ws) => <Calendar ws={ws} />}</WorkspaceGate>;
}
