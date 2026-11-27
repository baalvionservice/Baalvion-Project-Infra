'use client';

import { useEffect, useState } from 'react';
import { fetchData, listAudit, when, type AuditEvent, type Health, type Me, type Summary } from '@/lib/api';
import { QUEUES, SCREENS, type View } from '@/lib/nav';
import { plannedFor } from '@/lib/modules';
import { Breakdowns, SystemHealth } from './ui/Insights';
import { Icon } from './ui/icons';
import { Alert, label, PageHeader } from './ui/kit';

export type Totals = Record<string, number>;

export function Overview({ me, totals, open }: { me: Me; totals: Totals; open: (view: View) => void }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [failed, setFailed] = useState(false);
  const queues = QUEUES.filter((q) => me.permissions.includes(q.permission));
  const planned = plannedFor(me.role ?? '');
  const answered = queues.every((q) => totals[q.label] !== undefined);
  const waiting = queues.reduce((sum, q) => sum + (totals[q.label] ?? 0), 0);

  useEffect(() => {
    const has = (p: string) => me.permissions.includes(p);
    const fail = () => setFailed(true);
    if (has('report.read')) fetchData<Summary>('reports').then(setSummary, fail);
    if (has('health.read')) fetchData<Health>('health').then(setHealth, fail);
    if (has('audit.read')) listAudit().then((all) => setEvents(all.slice(0, 8)), fail);
  }, [me]);

  const subtitle = !queues.length
    ? 'There is no queue for your role.'
    : !answered
      ? 'Checking what is waiting…'
      : waiting
        ? `${waiting.toLocaleString()} ${waiting === 1 ? 'item is' : 'items are'} waiting for a decision.`
        : 'Nothing is waiting. You are all caught up.';

  return (
    <>
      <PageHeader title="Overview" description={subtitle} />
      {failed && <Alert>Some figures could not be loaded. Reload the page to try again.</Alert>}
      <section className="tiles" aria-label="Waiting for action">
        {queues.map((q) => (
          <button key={q.label} className={`tile ${totals[q.label] ? 'waiting' : 'clear'}`} onClick={() => open(q.view)}>
            <span className="top">
              <Icon name={SCREENS.find((s) => s.view === q.view)!.icon} />
              <Icon name="arrow" size={14} />
            </span>
            <b>{totals[q.label]?.toLocaleString() ?? '–'}</b>
            <span>{q.label}</span>
          </button>
        ))}
      </section>

      <div className="dashboard">
        {summary && <Breakdowns summary={summary} />}
        {health && <SystemHealth health={health} />}
        {events.length > 0 && (
          <section className="card">
            <h2>Recent staff activity</h2>
            <ul className="history">
              {events.map((e) => (
                <li key={e.id}>
                  {label(e.action.replaceAll('.', ' '))} · {e.target_type} {e.target_id}
                  <em>{label(e.actor_role)} · {when(e)}</em>
                </li>
              ))}
            </ul>
            <button className="link" onClick={() => open('audit')}>Full audit log</button>
          </section>
        )}
        {planned.map((m) => (
          <section key={m.name} className="card">
            <h2>{m.name} <span className="badge">Not built yet</span></h2>
            <p className="muted">{m.will}</p>
          </section>
        ))}
      </div>
    </>
  );
}
