'use client';

import { useCallback } from 'react';
import { Loading } from '@/components/gate';
import { Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { useLoad } from '@/lib/useLoad';

interface Status {
  google: { connected: boolean; serviceAccountEmail: string | null; pageSpeedKey: boolean; problem: string | null };
  dataforseo: boolean;
  bing: boolean;
  claude: boolean;
  limits: { dataforseo: number; claude: number };
  usedToday: Partial<Record<'dataforseo' | 'claude', number>>;
}

export default function ConnectionsPage() {
  const { data, error } = useLoad(useCallback(() => api<Status>('/connections'), []));
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading />;
  const rows = [
    { name: 'Search Console and Analytics', on: data.google.connected, cost: 'Free', use: 'Rankings, clicks, visits', set: 'GOOGLE_SERVICE_ACCOUNT_FILE', note: data.google.serviceAccountEmail && `Add ${data.google.serviceAccountEmail} as a user in each property.` },
    { name: 'PageSpeed Insights', on: data.google.pageSpeedKey, cost: 'Free', use: 'Speed scores', set: 'PAGESPEED_API_KEY', note: null },
    { name: 'Bing Webmaster Tools', on: data.bing, cost: 'Free', use: 'Bing searches', set: 'BING_WEBMASTER_API_KEY', note: null },
    { name: 'DataForSEO', on: data.dataforseo, cost: 'Paid per request', use: 'Search volumes, backlinks, competitors', set: 'DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD', note: `Today: ${data.usedToday.dataforseo ?? 0} of ${data.limits.dataforseo} requests.` },
    { name: 'Claude', on: data.claude, cost: 'Paid per use', use: 'AI fix suggestions', set: 'ANTHROPIC_API_KEY', note: `Today: ${data.usedToday.claude ?? 0} of ${data.limits.claude} requests.` },
  ];
  return (
    <>
      <PageHeader title="Connections" note="Outside services. Keys are set on the server and never typed into this website. Restart the service after changing them." />
      <div className="space-y-5">
        {data.google.problem && <Notice tone="error">{data.google.problem}</Notice>}
        <div className="panel overflow-x-auto">
          <table className="sheet">
            <thead><tr><th>Service</th><th>Used for</th><th>Cost</th><th>Server setting</th><th>Status</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.name}>
                <td><span className="name">{r.name}</span>{r.note && <span className="block break-all text-[12.5px] text-muted">{r.note}</span>}</td>
                <td>{r.use}</td><td>{r.cost}</td><td className="font-mono text-[12px]">{r.set}</td>
                <td className={r.on ? 'font-semibold text-accent' : 'text-muted'}>{r.on ? 'Key set' : 'Not connected'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <Panel title="Connecting Google">
          <ol className="list-decimal space-y-2 py-5 pl-10 pr-5">
            <li>In Google Cloud, enable the Search Console API, Google Analytics Data API and PageSpeed Insights API.</li>
            <li>Create a service account with a JSON key, and an API key for PageSpeed.</li>
            <li>Add the service account email as a user in each Search Console property, and as a Viewer in each Analytics property.</li>
            <li>Open each website here and fill in its property details under Settings.</li>
          </ol>
        </Panel>
      </div>
    </>
  );
}
