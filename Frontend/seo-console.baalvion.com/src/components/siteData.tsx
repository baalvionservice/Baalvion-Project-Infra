'use client';

import { useCallback } from 'react';
import { Bars, Ring, Trend } from './charts';
import { DataTable } from './dataTable';
import { Loading } from './gate';
import { useMe } from './me';
import { Button, Empty, Notice, Panel } from './ui';
import { api } from '@/lib/api';
import { date, number } from '@/lib/text';
import type { Site, SiteData, Speed } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

export type Source = 'search' | 'traffic' | 'speed';

function SpeedPanel({ title, speed }: { title: string; speed?: { data: Speed; fetchedAt: string } }) {
  if (!speed) return <Panel title={title}><Empty>Not measured yet.</Empty></Panel>;
  const { scores, lab, field } = speed.data;
  return (
    <Panel title={title} note={`Google PageSpeed, home page, ${date(speed.fetchedAt)}`}>
      <div className="grid grid-cols-2 gap-4 p-5 text-center sm:grid-cols-4">
        {([['Performance', scores.performance], ['SEO', scores.seo], ['Accessibility', scores.accessibility], ['Best practices', scores.bestPractices]] as const).map(([label, value]) => (
          <div key={label} className="flex flex-col items-center gap-1"><Ring score={value} size={110} /><span className="font-medium text-ink">{label}</span></div>
        ))}
      </div>
      <p className="border-t border-line px-5 py-3 text-muted">Largest paint {lab.lcp ?? '—'} · Layout shift {lab.cls ?? '—'} · Blocking time {lab.tbt ?? '—'} · {field ? `Real visitors: ${field.toLowerCase()}` : 'No real-visitor data'}</p>
    </Panel>
  );
}

export function SiteDataView({ site, source }: { site: Site; source: Source }) {
  const { canWork } = useMe();
  const { data, error, reload } = useLoad(useCallback(() => api<SiteData>(`/sites/${site.id}/data`), [site.id]));
  const action = useAction();
  const sync = (strategy?: 'mobile' | 'desktop') => void action.run(async () => {
    await api(`/sites/${site.id}/sync`, { method: 'POST', body: { source, strategy } });
    await reload();
  });
  const missing = (source === 'search' && !site.gscProperty) || (source === 'traffic' && !site.ga4PropertyId);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading />;
  const s = data.snapshots;

  return (
    <div className="space-y-6">
      {missing && <Notice tone="warn">This website has no {source === 'search' ? 'Search Console property' : 'Analytics property ID'} yet. An admin can add it under Settings.</Notice>}
      {action.error && <Notice tone="error">{action.error}</Notice>}
      {canWork && !missing && (
        <div className="flex gap-3">
          {source === 'speed' ? (
            <>
              <Button tone="primary" busy={action.busy} onClick={() => sync('mobile')}>Measure on mobile</Button>
              <Button busy={action.busy} onClick={() => sync('desktop')}>Measure on desktop</Button>
            </>
          ) : <Button tone="primary" busy={action.busy} onClick={() => sync()}>Get latest from Google</Button>}
        </div>
      )}
      {source === 'search' && (
        <>
          <Panel title="Search results" note={s.queries ? `Search Console, fetched ${date(s.queries.fetchedAt)}` : 'Search Console, last 90 days'}>
            <Trend label="Clicks" points={data.search.map((d) => ({ day: d.day, value: d.clicks }))} />
            <Trend label="Impressions" points={data.search.map((d) => ({ day: d.day, value: d.impressions }))} />
          </Panel>
          {s.queries && (
            <>
              <Panel title="Where your searches rank" note="Of the top searches in the last 28 days">
                <Bars items={([['Positions 1–3', 0, 3.5], ['Positions 4–10', 3.5, 10.5], ['Positions 11–20', 10.5, 20.5], ['Position 21 and lower', 20.5, Infinity]] as const)
                  .map(([label, low, high]) => ({ label, value: s.queries!.data.filter((q) => q.position >= low && q.position < high).length }))} />
              </Panel>
              <Panel title="Opportunities" note="Searches at positions 4 to 20, most seen first: improving these pages is likely to pay off soonest">
                <DataTable file={`${site.name}-opportunities.csv`} size={10} head={['Search', 'Impressions', 'Clicks', 'Position']}
                  rows={s.queries.data.filter((q) => q.position >= 3.5 && q.position < 20.5).sort((a, b) => b.impressions - a.impressions).map((q) => [q.key, q.impressions, q.clicks, Number(q.position.toFixed(1))])} />
              </Panel>
            </>
          )}
          {([['Top searches', 'Search', s.queries], ['Top pages', 'Page', s.searchPages]] as const).map(([title, first, snap]) => (
            <Panel key={title} title={title} note="Last 28 days">
              <DataTable file={`${site.name}-${title}.csv`} size={10} head={[first, 'Clicks', 'Impressions', 'Click rate %', 'Position']}
                rows={(snap?.data ?? []).map((r) => [r.key, r.clicks, r.impressions, Number((r.ctr * 100).toFixed(1)), Number(r.position.toFixed(1))])} />
            </Panel>
          ))}
        </>
      )}
      {source === 'traffic' && (
        <>
          <Panel title="Visits" note={s.channels ? `Google Analytics, fetched ${date(s.channels.fetchedAt)}` : 'Google Analytics, last 90 days'}>
            <Trend label="Sessions" points={data.traffic.map((d) => ({ day: d.day, value: d.sessions }))} />
            <Trend label="Page views" points={data.traffic.map((d) => ({ day: d.day, value: d.views }))} />
          </Panel>
          <Panel title="Where visits come from" note="Last 28 days">
            <Bars items={(s.channels?.data ?? []).map((r) => ({ label: r.key, value: r.sessions }))} />
          </Panel>
          <Panel title="Most viewed pages" note="Last 28 days">
            <DataTable file={`${site.name}-pages.csv`} size={10} head={['Page', 'Views']} rows={(s.trafficPages?.data ?? []).map((r) => [r.key, r.views])} />
          </Panel>
        </>
      )}
      {source === 'speed' && (
        <>
          <SpeedPanel title="Mobile" speed={s['speed:mobile']} />
          <SpeedPanel title="Desktop" speed={s['speed:desktop']} />
        </>
      )}
    </div>
  );
}
