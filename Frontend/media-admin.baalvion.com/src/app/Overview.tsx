'use client';

import { useEffect, useState } from 'react';
import { fetchData, fetchPage, listAudit, type AuditEvent, type Health, type Me, type Row, type Summary } from '@/lib/api';
import { QUEUES, type Focus, type Queue, type View } from '@/lib/nav';
import { OPEN_STAGES, type Production } from '@/lib/production';
import { MyDay, type MyDayData } from './MyDay';
import { Alert, Empty, label, Loading } from './ui/kit';

export type Totals = Record<string, number>;

interface Waiting {
  key: string;
  queue: Queue;
  title: string;
  detail: string;
  since: number;
  focus?: Focus;
}

const SHOWN = 15;
const TABS: Partial<Record<View, string>> = { inbox: 'Applications', creators: 'Creators', brands: 'Brands', briefs: 'Campaigns', support: 'Support', rights: 'Copyright', privacy: 'Privacy' };

/** The oldest items of one queue. Lists arrive newest first, so a long queue needs its last page. */
async function oldest(queue: Queue): Promise<Waiting[]> {
  let { rows, total } = await fetchPage<Row>(`${queue.path}&limit=100`);
  if (total > 100) rows = (await fetchPage<Row>(`${queue.path}&limit=100&page=${Math.ceil(total / 100)}`)).rows;
  return rows.map((row) => {
    const { title, detail, q } = queue.item(row);
    return { key: `${queue.label}-${row.id}`, queue, title, detail, since: Date.parse(row.created_at ?? row.createdAt), focus: q ? { q, id: row.id } : undefined };
  });
}

const age = (since: number) => {
  const minutes = Math.max(1, Math.round((Date.now() - since) / 60_000));
  if (Number.isNaN(minutes)) return '';
  if (minutes < 60) return `${minutes} min`;
  const [n, unit] = minutes < 48 * 60 ? [Math.round(minutes / 60), 'hour'] : [Math.round(minutes / 1440), 'day'];
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
};

function Pipeline({ title, steps, onOpen }: { title: string; steps: [string, number][]; onOpen: () => void }) {
  return (
    <section className="block">
      <h3>{title}</h3>
      <div className="pipeline">
        {steps.map(([name, count]) => (
          <button key={name} onClick={onOpen} className={count ? 'stage has' : 'stage'}>
            <b>{count.toLocaleString()}</b>
            <span>{label(name)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function Overview({ me, totals, open, day, dayFailed }: { me: Me; totals: Totals; open: (view: View, focus?: Focus) => void; day: MyDayData | null; dayFailed: boolean }) {
  const [items, setItems] = useState<Waiting[] | null>(null);
  const [board, setBoard] = useState<Production[] | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [tab, setTab] = useState<View | ''>('');
  const [failed, setFailed] = useState(false);
  const queues = QUEUES.filter((q) => me.permissions.includes(q.permission));
  const answered = queues.every((q) => totals[q.label] !== undefined);
  const waiting = queues.reduce((sum, q) => sum + (totals[q.label] ?? 0), 0);

  useEffect(() => {
    const has = (p: string) => me.permissions.includes(p);
    const fail = () => setFailed(true);
    const mine = QUEUES.filter((q) => has(q.permission));
    Promise.all(mine.map((q) => oldest(q).catch(() => { fail(); return [] as Waiting[]; })))
      .then((lists) => setItems(lists.flat().sort((a, b) => a.since - b.since)));
    if (has('production.read')) fetchData<Production[]>('productions/board').then(setBoard, fail);
    if (has('report.read')) fetchData<Summary>('reports').then(setSummary, fail);
    if (has('health.read')) fetchData<Health>('health').then(setHealth, fail);
    if (has('audit.read')) listAudit().then((all) => setEvents(all.slice(0, 7)), fail);
  }, [me]);

  const views = [...new Set(queues.map((q) => q.view))];
  const count = (view: View) => queues.filter((q) => q.view === view).reduce((sum, q) => sum + (totals[q.label] ?? 0), 0);
  const approvals = day?.mine.find((g) => g.key === 'my_approvals')?.count ?? 0;
  const attention = day?.alerts.reduce((sum, a) => sum + a.count, 0) ?? 0;
  const decisions = waiting + approvals;
  const shown = (items ?? []).filter((i) => !tab || i.queue.view === tab).slice(0, SHOWN);
  const first = items?.[0];
  const go = (item: Waiting) => open(item.queue.view, item.focus);

  // "All caught up" only when nothing anywhere on this page is waiting.
  const headline = !answered || (!day && !dayFailed)
    ? 'Checking what is waiting…'
    : decisions
      ? `${decisions.toLocaleString()} ${decisions === 1 ? 'decision' : 'decisions'} waiting for you.`
      : attention
        ? `${attention.toLocaleString()} ${attention === 1 ? 'item needs' : 'items need'} attention.`
        : dayFailed
          ? 'Welcome back.'
          : 'You are all caught up.';

  return (
    <>
      <section className="hero">
        <div>
          <h1>{headline}</h1>
          <p>
            {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
            {first && ` · the oldest has waited ${age(first.since)}`}
            {decisions > 0 && attention > 0 && ` · ${attention} need attention`}
          </p>
        </div>
        {first && <button onClick={() => go(first)}>Start with the oldest →</button>}
      </section>

      <div className="todaybody">
        <div>
          {(failed || dayFailed) && <Alert>Some figures could not be loaded. Reload the page to try again.</Alert>}
          {day && <MyDay data={day} open={open} />}
          {queues.length > 0 && (
            <>
              <div className="tabs" role="group" aria-label="Show">
                <button aria-pressed={!tab} onClick={() => setTab('')}>Everything <em>{answered ? waiting : ''}</em></button>
                {views.filter((v) => count(v) > 0).map((v) => (
                  <button key={v} aria-pressed={tab === v} onClick={() => setTab(v)}>{TABS[v]} <em>{count(v)}</em></button>
                ))}
              </div>
              {!items && <Loading />}
              {items && shown.length === 0 && <Empty icon="check" title="Nothing is waiting here" />}
              <ul className="worklist">
                {shown.map((item) => (
                  <li key={item.key}>
                    <span className={`kind ${item.queue.view}`}>{item.queue.label}</span>
                    <span className="what">
                      <b>{item.title}</b>
                      <small>{item.detail}</small>
                    </span>
                    <span className="age">{age(item.since)}</span>
                    <button onClick={() => go(item)}>{item.queue.action}</button>
                  </li>
                ))}
              </ul>
              {items && (tab ? count(tab) : waiting) > shown.length && <p className="muted">Showing the {shown.length} that have waited longest. Open a section for the rest.</p>}
            </>
          )}

          {board && <Pipeline title="In production" steps={OPEN_STAGES.map((s) => [s, board.filter((p) => p.status === s).length])} onOpen={() => open('production')} />}
          {summary?.creators && <Pipeline title="Creator pipeline" steps={['applied', 'screening', 'approved', 'onboarding', 'active'].map((s) => [s, summary.creators[s] ?? 0])} onOpen={() => open('creators')} />}
        </div>

        <aside>
          {health && (
            <section className="block">
              <h3>System</h3>
              <ul className="facts">
                <li><span>database</span><span className={health.database === 'ok' ? 'on' : 'late'}>{health.database === 'ok' ? 'Working' : 'Unreachable'}</span></li>
                {Object.entries(health.integrations).map(([name, value]) => <li key={name}><span>{label(name)}</span><span>{value}</span></li>)}
              </ul>
            </section>
          )}
          {events.length > 0 && (
            <section className="block">
              <h3>Latest activity</h3>
              <ul className="activity">
                {events.map((e) => (
                  <li key={e.id}>
                    {label(e.action.replaceAll('.', ' '))}
                    <small>{label(e.actor_role)} · {age(Date.parse(e.created_at ?? e.createdAt ?? ''))} ago</small>
                  </li>
                ))}
              </ul>
              <button className="link" onClick={() => open('audit')}>Full audit log</button>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
