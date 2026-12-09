'use client';

import Link from 'next/link';
import { useCallback } from 'react';
import { missing, troubles } from '@/components/activity';
import { BusinessTable, usedShare } from '@/components/businesses';
import { MinutesChart } from '@/components/chart';
import { Loading } from '@/components/gate';
import { SectorTable } from '@/components/sectors';
import { ButtonLink, Empty, Figures, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { useDesk } from '@/lib/desk';
import { count, formatDate, formatMoney, formatTotals } from '@/lib/text';
import type { Activity, CampaignOverview, Overview, QueueEntry, SalesTeam } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

interface Waiting {
  key: string;
  what: string;
  who: string;
  action: string;
  href: string;
}

function waitingOn(overview: Overview, approvals: QueueEntry[], activity: Activity): Waiting[] {
  const paying = new Set(overview.accounts.filter((a) => a.subscriptionId).map((a) => a.id));
  return [
    ...activity.businesses.flatMap((b) => troubles(b).map((what) => ({ key: `trouble-${b.id}-${what}`, what, who: b.name, action: 'Open', href: `/businesses/${b.id}` }))),
    // Someone who is paying and cannot yet use what they bought.
    ...activity.businesses.filter((b) => paying.has(b.id) && missing(b).length > 0).map((b) => ({
      key: `setup-${b.id}`, what: `Paying, ${count(missing(b).length, 'set-up step')} left`, who: b.name, action: 'Help', href: `/businesses/${b.id}`,
    })),
    ...approvals.map((a) => ({
      key: `approve-${a.workspaceId}`, what: 'Approve calling papers',
      who: a.submittedAt ? `${a.name}, sent ${formatDate(a.submittedAt)}` : a.name,
      action: 'Review', href: `/safety?open=${a.workspaceId}`,
    })),
    ...overview.accounts.filter((a) => a.endingSoon).map((a) => ({
      key: `ends-${a.id}`, what: `Plan ends ${formatDate(a.endsOn!)}`, who: a.name, action: 'Renew', href: `/businesses/${a.id}`,
    })),
    ...overview.accounts.filter((a) => a.subscriptionId && usedShare(a) >= 0.9).map((a) => ({
      key: `minutes-${a.id}`, what: `${Math.round(usedShare(a) * 100)}% of minutes used`, who: a.name, action: 'Open', href: `/businesses/${a.id}`,
    })),
    ...overview.outstanding.map((o) => ({
      key: `due-${o.subscriptionId}`, what: `${formatMoney(o.currency, o.due)} still to collect`, who: o.name, action: 'Record', href: `/businesses/${o.workspaceId}`,
    })),
  ];
}

const SHOWN = 6;

function heading(waiting: number) {
  if (waiting === 0) return 'Nothing is waiting for you.';
  return waiting === 1 ? 'One thing needs you.' : `${waiting} things need you.`;
}

export default function Today() {
  const { overview, approvals, error } = useDesk();
  const team = useLoad(useCallback(() => api<SalesTeam>('/platform/sales'), []));
  const activity = useLoad(useCallback(() => api<Activity>('/platform/activity'), []));
  const running = useLoad(useCallback(() => api<CampaignOverview>('/platform/campaigns'), []));
  const failed = error ?? team.error ?? activity.error ?? running.error;

  if (failed) return <Notice tone="error">{failed}</Notice>;
  if (!overview || !approvals || !team.data || !activity.data || !running.data) return <Loading />;

  const waiting = waitingOn(overview, approvals, activity.data);
  const onPlan = overview.accounts.filter((a) => a.subscriptionId);
  const ending = onPlan.filter((a) => a.endingSoon).length;
  const minutes = overview.calls.reduce((n, c) => n + c.minutes, 0);
  const calls = overview.calls.reduce((n, c) => n + c.calls, 0);
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <>
      <PageHeader title={heading(waiting.length)} note={date} actions={<ButtonLink href="/team">Invite a salesperson</ButtonLink>} />
      <div className="space-y-8">
        <Figures
          items={[
            { label: 'Received, last 12 months', value: formatTotals(overview.received), note: 'Payments you recorded' },
            { label: 'Still to collect', value: formatTotals(overview.outstandingTotals), note: count(overview.outstanding.length, 'plan') + ' not fully paid' },
            { label: 'Businesses on a plan', value: onPlan.length, note: ending ? `${ending} ending within 30 days` : `of ${count(overview.accounts.length, 'business', 'businesses')}` },
            { label: 'Agent minutes, 30 days', value: minutes.toLocaleString('en-GB'), note: count(calls, 'agent call') },
          ]}
        />

        <div className="grid gap-8 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <Panel title="Minutes your agents talked" note="Each day for the last 30 days"><MinutesChart days={overview.daily} /></Panel>
          <Panel title="Needs you">
            {waiting.length === 0 ? <Empty>You are up to date.</Empty> : (
              <ul className="divide-y divide-line">
                {waiting.slice(0, SHOWN).map((w) => (
                  <li key={w.key} className="flex items-center justify-between gap-4 px-5 py-3.5">
                    <span><span className="block font-medium text-ink">{w.what}</span><span className="block text-[12.5px] text-muted">{w.who}</span></span>
                    <Link href={w.href} className="link whitespace-nowrap text-[13px]">{w.action}</Link>
                  </li>
                ))}
              </ul>
            )}
            {waiting.length > SHOWN && <p className="border-t border-line px-5 py-3 text-[12.5px] text-muted">And {waiting.length - SHOWN} more. The numbers in the menu show where.</p>}
          </Panel>
        </div>

        <Panel title="Campaigns" note={`${running.data.calling} of ${running.data.lines} calls going on now. Running, and finished in the last 7 days`}>
          {running.data.campaigns.length === 0 ? <Empty>No campaign has run yet.</Empty> : (
            <ul className="divide-y divide-line">
              {running.data.campaigns.map((c) => {
                const share = c.figures.total ? Math.round((c.figures.dialled / c.figures.total) * 100) : 0;
                return (
                  <li key={c.id} className="px-5 py-3.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <span><Link href={`/businesses/${c.businessId}`} className="name underline-offset-4 hover:underline">{c.name}</Link><span className="ml-2 text-[12.5px] text-muted">{c.business}</span></span>
                      <span className="text-[13px] text-muted">
                        {c.status === 'running' ? 'Running' : c.status === 'finished' ? 'Finished' : c.status === 'paused' ? 'Paused' : 'Stopped'}
                        {c.onEnquiries ? ` · ${c.figures.dialled} new enquiries rung` : ` · ${c.figures.dialled} of ${c.figures.total} rung`} · {c.figures.spoken} spoken to · {c.figures.wantPerson} want a person
                      </span>
                    </div>
                    {!c.onEnquiries && <div className="mt-2 h-2 overflow-hidden rounded-full bg-soft" role="img" aria-label={`${share}% rung`}><span className="block h-full rounded-full bg-accent" style={{ width: `${share}%` }} /></div>}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <SectorTable activity={activity.data} paying={new Set(onPlan.map((a) => a.id))} />

        <div className="grid gap-8 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <Panel title="Businesses"><BusinessTable accounts={overview.accounts} empty="No business has joined yet." /></Panel>
          <Panel title="Your sales team">
            {team.data.people.length === 0 ? <Empty>Nobody yet. <Link href="/team" className="link">Invite the first salesperson</Link></Empty> : (
              <ul className="divide-y divide-line">
                {team.data.people.map((p) => (
                  <li key={p.userId} className="flex items-center justify-between gap-4 px-5 py-3.5">
                    <span><span className="name block">{p.name}</span><span className="block text-[12.5px] text-muted">{p.areas.join(', ')}</span></span>
                    <span className="whitespace-nowrap text-right text-[13px]">{p.businesses} visited<span className="block text-muted">{p.joined} joined</span></span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
