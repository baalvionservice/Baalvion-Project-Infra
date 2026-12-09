'use client';

import { useCallback } from 'react';
import { DataTable } from './dataTable';
import { Loading } from './gate';
import { Empty, Notice, Panel } from './ui';
import { api } from '@/lib/api';
import { date, number } from '@/lib/text';
import type { Opportunities } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

const pct = (v: number | null) => (v === null ? '—' : `${(v * 100).toFixed(1)}%`);
const INTENT = { informational: 'Wants to learn', commercial: 'Comparing options', transactional: 'Ready to act', navigational: 'Looking for you', unclear: 'Unclear' } as const;

export function OpportunitiesView({ siteId }: { siteId: string }) {
  const { data, error } = useLoad(useCallback(() => api<Opportunities>(`/sites/${siteId}/opportunities`), [siteId]));
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading />;
  if (!data.connected) return <div className="panel"><Empty>These come from Google Search Console. Get the latest from Google on the Search tab first.</Empty></div>;
  return (
    <div className="space-y-6">
      <Notice>Estimates compare each query with how this website does for its own better-placed queries, using {number(data.queries)} queries from {date(data.fetchedAt)}. They are not forecasts and no ranking is promised.</Notice>
      <Panel title="How often this website is clicked, by position" note="Needs 200 impressions in a group to show a rate">
        <div className="overflow-x-auto"><table className="sheet"><thead><tr><th>Position</th><th>Queries</th><th>Impressions</th><th>Clicked</th></tr></thead>
          <tbody>{data.curve.map((c) => <tr key={c.label}><td>{c.label}</td><td>{number(c.queries)}</td><td>{number(c.impressions)}</td><td>{pct(c.ctr)}</td></tr>)}</tbody></table></div>
      </Panel>
      <Panel title="Almost on the first page" note="Positions 4 to 20. The extra clicks are what a month would add if each query were clicked as often as this website's top-three queries.">
        {data.striking.length === 0 ? <Empty>Nothing with enough impressions.</Empty> : (
          <DataTable file="striking-distance.csv" size={10} head={['Query', 'Position', 'Impressions', 'Clicks', 'Possible extra clicks', 'Confidence', 'Intent']}
            rows={data.striking.map((r) => [r.key, Math.round(r.position * 10) / 10, r.impressions, r.clicks, r.extraClicks, r.confidence, INTENT[r.intent as keyof typeof INTENT] ?? r.intent])} />
        )}
      </Panel>
      <Panel title="Shown often, clicked rarely" note="Well placed, but clicked less than half as often as other queries in the same position range. The title or description may not match what people want.">
        {data.lowCtr.length === 0 ? <Empty>None found.</Empty> : (
          <DataTable file="low-click-rate.csv" size={10} head={['Query', 'Position', 'Impressions', 'Clicked', 'Typical here', 'Intent']}
            rows={data.lowCtr.map((r) => [r.key, Math.round(r.position * 10) / 10, r.impressions, pct(r.ctr), pct(r.typical), INTENT[r.intent as keyof typeof INTENT] ?? r.intent])} />
        )}
      </Panel>
      <Panel title="What people are looking for" note="Intent is read from the words in the query, in English only. Treat it as a guide.">
        <div className="overflow-x-auto"><table className="sheet"><thead><tr><th>Intent</th><th>Queries</th><th>Impressions</th><th>Clicks</th></tr></thead>
          <tbody>{Object.entries(data.intents).sort((a, b) => b[1].impressions - a[1].impressions).map(([k, v]) => <tr key={k}><td>{INTENT[k as keyof typeof INTENT] ?? k}</td><td>{number(v.queries)}</td><td>{number(v.impressions)}</td><td>{number(v.clicks)}</td></tr>)}</tbody></table></div>
      </Panel>
      <Panel title="Keyword groups" note="Queries that share a word. Pages that cover a group well are worth building around.">
        <DataTable file="keyword-groups.csv" size={10} head={['Group', 'Queries', 'Impressions', 'Clicks', 'Average position', 'Examples']}
          rows={data.groups.map((g) => [g.topic ?? '(no shared word)', g.queries, g.impressions, g.clicks, g.position, g.examples.join(' · ')])} />
      </Panel>
    </div>
  );
}
