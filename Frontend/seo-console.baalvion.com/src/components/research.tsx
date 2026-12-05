'use client';

import { useCallback } from 'react';
import { Bars } from './charts';
import { DataTable } from './dataTable';
import { Loading } from './gate';
import { useMe } from './me';
import { Button, Empty, Field, Figures, Notice, Panel } from './ui';
import { api } from '@/lib/api';
import { date, number } from '@/lib/text';
import type { Keyword, Research, Site } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

const PAID = 'This asks DataForSEO, which charges your account for each request.';

export function KeywordsView({ site }: { site: Site }) {
  const { isCompany, canWork, isAdmin } = useMe();
  const list = useLoad(useCallback(() => api<Keyword[]>(`/sites/${site.id}/keywords`), [site.id]));
  const { busy, error, run } = useAction();
  const change = (path: string, method: string, body?: object) => run(async () => { await api(`/sites/${site.id}/keywords${path}`, { method, body }); await list.reload(); });
  if (list.error) return <Notice tone="error">{list.error}</Notice>;
  if (!list.data) return <Loading />;
  const latest = (k: Keyword) => k.ranks?.at(-1);
  const moved = (k: Keyword) => (k.ranks && k.ranks.length > 1 ? Number((k.ranks.at(-2)!.position - k.ranks.at(-1)!.position).toFixed(1)) : null);

  return (
    <div className="space-y-5">
      {error && <Notice tone="error">{error}</Notice>}
      {isCompany && !site.gscProperty && <Notice tone="warn">Positions come from Search Console. Add this website’s property under Settings to fill them in.</Notice>}
      {canWork && (
        <Panel title="Follow keywords" note="One per line, up to 200 for each website">
          <form className="space-y-3 p-5" onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const keywords = String(new FormData(form).get('keywords')).split('\n').map((k) => k.trim()).filter(Boolean);
            if (keywords.length) void change('', 'POST', { keywords }).then((ok) => { if (ok) form.reset(); });
          }}>
            <Field label="Keywords"><textarea name="keywords" rows={3} required className="control py-2" /></Field>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" tone="primary" busy={busy}>Add</Button>
              {isAdmin && <Button busy={busy} disabled={!list.data.length} title={PAID} onClick={() => { if (window.confirm(`${PAID} Continue?`)) void change('/volumes', 'POST'); }}>Get search volumes (paid)</Button>}
            </div>
          </form>
        </Panel>
      )}
      <Panel title="Followed keywords" note="Position is the average Search Console reported for the last 28 days. A positive change means it moved up.">
        <DataTable file={`${site.name}-keywords.csv`} head={['Keyword', 'Position', 'Change', 'Clicks', 'Impressions', 'Monthly searches', 'Cost per click (USD)', 'Competition']}
          rows={list.data.map((k) => [k.keyword, latest(k) ? Number(latest(k)!.position.toFixed(1)) : null, moved(k), latest(k)?.clicks ?? null, latest(k)?.impressions ?? null, k.searchVolume, k.cpc, k.competition])} />
        {canWork && list.data.length > 0 && (
          <div className="flex flex-wrap gap-2 border-t border-line p-4">
            <span className="text-muted">Stop following:</span>
            {list.data.map((k) => <button key={k.keyword} type="button" className="rounded border border-line px-2 py-0.5 hover:border-danger hover:text-danger" onClick={() => void change('', 'DELETE', { keyword: k.keyword })}>{k.keyword} ✕</button>)}
          </div>
        )}
      </Panel>
    </div>
  );
}

export function ResearchView({ site, kind }: { site: Site; kind: 'backlinks' | 'competitors' }) {
  const { isAdmin } = useMe();
  const research = useLoad(useCallback(() => api<Research>(`/sites/${site.id}/research`), [site.id]));
  const { busy, error, run } = useAction();
  if (research.error) return <Notice tone="error">{research.error}</Notice>;
  if (!research.data) return <Loading />;
  const links = research.data.backlinks;
  const rivals = research.data.competitors;
  const snap = kind === 'backlinks' ? links : rivals;

  return (
    <div className="space-y-5">
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap items-center gap-3">
        {isAdmin && (
          <Button tone="primary" busy={busy} onClick={() => { if (window.confirm(`${PAID} Continue?`)) void run(async () => { await api(`/sites/${site.id}/${kind}`, { method: 'POST' }); await research.reload(); }); }}>
            Get latest (paid)
          </Button>
        )}
        <span className="text-muted">{snap ? `Fetched ${date(snap.fetchedAt)} from DataForSEO` : 'Not fetched yet'}</span>
      </div>
      {!snap && <Panel title={kind === 'backlinks' ? 'Backlinks' : 'Competitors'}><Empty>This needs a DataForSEO account. See Connections.</Empty></Panel>}
      {kind === 'backlinks' && links && (
        <>
          <Figures items={[
            { label: 'Backlinks', value: number(links.data.summary.backlinks) },
            { label: 'Referring domains', value: number(links.data.summary.referringDomains) },
            { label: 'Broken backlinks', value: number(links.data.summary.brokenBacklinks) },
            { label: 'Domain rank', value: links.data.summary.rank ?? '—', note: 'DataForSEO’s scale, up to 1000' },
          ]} />
          <Panel title="Websites linking to you" note="The 100 strongest">
            <DataTable file={`${site.name}-referring-domains.csv`} head={['Domain', 'Rank', 'Links', 'First seen']} rows={links.data.referring.map((r) => [r.domain, r.rank, r.backlinks, r.firstSeen])} />
          </Panel>
        </>
      )}
      {kind === 'competitors' && rivals && (
        <>
          <Panel title="Most shared searches" note="Search results where both of you appear">
            <Bars items={rivals.data.items.slice(0, 10).map((c) => ({ label: c.domain, value: c.sharedKeywords }))} />
          </Panel>
          <Panel title="Competitors">
            <DataTable file={`${site.name}-competitors.csv`} head={['Domain', 'Shared searches', 'Their average position', 'Their searches', 'Estimated visits']}
              rows={rivals.data.items.map((c) => [c.domain, c.sharedKeywords, c.averagePosition == null ? null : Math.round(c.averagePosition), c.keywords, c.estimatedVisits])} />
          </Panel>
        </>
      )}
    </div>
  );
}

export function BingPanel({ site }: { site: Site }) {
  const { canWork } = useMe();
  const research = useLoad(useCallback(() => api<Research>(`/sites/${site.id}/research`), [site.id]));
  const { busy, error, run } = useAction();
  const bing = research.data?.bingQueries;
  return (
    <Panel title="Bing searches" note={bing ? `Bing Webmaster Tools, fetched ${date(bing.fetchedAt)}` : 'Bing Webmaster Tools'}>
      {(error || research.error) && <div className="p-4"><Notice tone="error">{error ?? research.error}</Notice></div>}
      {canWork && <div className="px-5 py-3"><Button busy={busy} onClick={() => void run(async () => { await api(`/sites/${site.id}/sync`, { method: 'POST', body: { source: 'bing' } }); await research.reload(); })}>Get latest from Bing</Button></div>}
      <DataTable file={`${site.name}-bing.csv`} size={10} head={['Search', 'Clicks', 'Impressions', 'Position']} rows={(bing?.data ?? []).map((r) => [r.key, r.clicks, r.impressions, Number(r.position.toFixed(1))])} />
    </Panel>
  );
}
