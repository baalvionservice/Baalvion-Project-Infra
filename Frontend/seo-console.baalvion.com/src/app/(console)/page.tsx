'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { SEVERITIES, Tag } from '@/components/badges';
import { Bars, Ring, verdict } from '@/components/charts';
import { Loading } from '@/components/gate';
import { useMe } from '@/components/me';
import { SiteForm } from '@/components/siteForm';
import { Button, Empty, Figures, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { date, number } from '@/lib/text';
import type { Severity, Site } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

function Totals({ sites }: { sites: Site[] }) {
  const scores = sites.flatMap((s) => (s.result?.score == null ? [] : [s.result.score]));
  const open = (v: Severity) => sites.reduce((n, s) => n + (s.openIssues?.[v] ?? 0), 0);
  return (
    <div className="mb-5 space-y-5">
      <Figures items={[
        { label: 'Websites', value: sites.length, note: `${scores.length} audited` },
        { label: 'Average health', value: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : '—', note: 'Our score, out of 100' },
        { label: 'Serious issues', value: number(open('critical') + open('high')), note: 'Critical and high, open' },
        { label: 'Other issues', value: number(open('medium') + open('low')), note: 'Medium and low, open' },
      ]} />
      <Panel title="Open issues by website">
        <Bars items={sites.map((s) => ({ label: s.name, value: SEVERITIES.reduce((n, v) => n + (s.openIssues?.[v] ?? 0), 0) }))} />
      </Panel>
    </div>
  );
}

export default function WebsitesPage() {
  const { isAdmin } = useMe();
  const [adding, setAdding] = useState(false);
  const { data, error, reload } = useLoad(useCallback(() => api<Site[]>('/sites'), []));
  const waiting = data?.some((s) => s.lastAudit?.status === 'queued' || s.lastAudit?.status === 'running');

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void reload(), 5000);
    return () => clearInterval(timer);
  }, [waiting, reload]);

  return (
    <>
      <PageHeader title="Dashboard" note="Health and open issues of every website the team looks after."
        actions={isAdmin && <Button tone="primary" onClick={() => setAdding(!adding)}>{adding ? 'Close' : 'Add website'}</Button>} />
      {adding && <Panel title="Add a website" className="mb-6"><SiteForm onSaved={() => { setAdding(false); void reload(); }} /></Panel>}
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && data.length > 0 && <Totals sites={data} />}
      {data && (
        <div className="panel overflow-x-auto">
          {data.length === 0 ? <Empty>No websites yet.{isAdmin ? ' Add the first one.' : ' An admin has to add one.'}</Empty> : (
            <table className="sheet">
              <thead><tr><th>Website</th><th>Health</th><th>Pages without serious issues</th><th>Open issues</th><th>Last audit</th></tr></thead>
              <tbody>
                {data.map((s) => (
                  <tr key={s.id}>
                    <td><Link href={`/sites/${s.id}`} className="name link">{s.name}</Link><span className="block text-[12.5px] text-muted">{s.url}</span></td>
                    <td>{s.result?.score == null ? '—' : <span className="flex items-center gap-2"><Ring score={s.result.score} size={52} /><span className="text-[12.5px] text-muted">{verdict(s.result.score).word}</span></span>}</td>
                    <td>{s.result ? <><span className="name">{s.result.cleanPages} of {s.result.pagesChecked}</span>{!s.result.complete && <span className="block text-[12.5px] text-muted">Part of the site only</span>}</> : '—'}</td>
                    <td><span className="flex flex-wrap gap-1.5">{SEVERITIES.filter((v) => s.openIssues?.[v]).map((v) => <Tag key={v} severity={v} count={s.openIssues![v]} />)}{!s.openIssues && (s.result ? 'None' : '—')}</span></td>
                    <td>{!s.lastAudit ? 'Never' : s.lastAudit.status === 'done' ? date(s.lastAudit.finishedAt) : s.lastAudit.status === 'failed' ? <span className="text-danger">Failed: {s.lastAudit.error}</span> : s.lastAudit.status === 'running' ? 'Running…' : 'Waiting…'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </>
  );
}
