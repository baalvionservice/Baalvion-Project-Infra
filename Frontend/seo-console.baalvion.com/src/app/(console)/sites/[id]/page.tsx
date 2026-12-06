'use client';

import { cx } from '@baalvion/design';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ActionPlan } from '@/components/actionPlan';
import { OpportunitiesView } from '@/components/opportunities';
import { Graph } from '@/components/siteGraph';
import { DataTable } from '@/components/dataTable';
import { Loading } from '@/components/gate';
import { IssueList } from '@/components/issueList';
import { useMe } from '@/components/me';
import { BingPanel, KeywordsView, ResearchView } from '@/components/research';
import { SiteDataView } from '@/components/siteData';
import { SiteForm } from '@/components/siteForm';
import { SiteOverview } from '@/components/siteOverview';
import { VerifySite } from '@/components/verifySite';
import { Button, Empty, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { BASE_PATH } from '@/lib/session';
import { date } from '@/lib/text';
import type { Audit, Overview, Site } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

const TABS = { overview: 'Overview', plan: 'Action plan', opportunities: 'Opportunities', issues: 'Issues', keywords: 'Keywords', backlinks: 'Backlinks', competitors: 'Competitors', pages: 'Pages', links: 'Link ideas', graph: 'Site map', audits: 'Audits', search: 'Search', traffic: 'Traffic', speed: 'Speed', settings: 'Settings' } as const;
type Tab = keyof typeof TABS;

export default function SitePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { isAdmin, canWork, isCompany } = useMe();
  const [tab, setTab] = useState<Tab>('overview');
  const site = useLoad(useCallback(() => api<Site>(`/sites/${id}`), [id]));
  const audits = useLoad(useCallback(() => api<Audit[]>(`/sites/${id}/audits`), [id]));
  const overview = useLoad(useCallback(() => api<Overview>(`/sites/${id}/overview`), [id]));
  const [check, setCheck] = useState('');
  const action = useAction();
  const latest = audits.data?.[0];
  const waiting = latest?.status === 'queued' || latest?.status === 'running';
  const { reload: reloadSite } = site;
  const { reload: reloadAudits } = audits;
  const { reload: reloadOverview } = overview;

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => { void reloadAudits(); void reloadSite(); }, 5000);
    return () => clearInterval(timer);
  }, [waiting, reloadAudits, reloadSite]);

  // When a run ends, the overview is read again.
  useEffect(() => {
    if (!waiting) void reloadOverview();
  }, [waiting, latest?.id, reloadOverview]);

  if (site.error) return <Notice tone="error">{site.error}</Notice>;
  if (!site.data) return <Loading />;
  const s = site.data;

  return (
    <>
      <PageHeader title={s.name}
        note={<a className="link" href={s.url} target="_blank" rel="noreferrer">{s.url}</a>}
        actions={canWork && s.verified && (
          <Button tone="primary" busy={action.busy} disabled={waiting}
            onClick={() => void action.run(async () => { await api(`/sites/${id}/audits`, { method: 'POST' }); await reloadAudits(); })}>
            {waiting ? 'Audit in progress…' : 'Run audit'}
          </Button>
        )} />
      <div className="space-y-6">
        {!s.verified && <VerifySite site={s} canCheck={isAdmin} onVerified={() => void reloadSite()} />}
        {action.error && <Notice tone="error">{action.error}</Notice>}
        {s.result && <p><a className="link" href={`${BASE_PATH}/report-client/${id}`}>Client report (save as PDF)</a></p>}
        {latest?.status === 'failed' && <Notice tone="error">The last audit failed: {latest.error}</Notice>}
        <div role="tablist" className="flex flex-wrap gap-1 border-b border-line">
          {(Object.keys(TABS) as Tab[]).filter((t) => (t !== 'settings' || isAdmin) && (isCompany || (t !== 'search' && t !== 'traffic' && t !== 'opportunities'))).map((t) => (
            <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => setTab(t)}
              className={cx('-mb-px border-b-2 px-4 py-2.5 font-medium', tab === t ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink')}>
              {TABS[t]}
            </button>
          ))}
        </div>
        {/* Keyed on the finished audit so the list reloads when a run ends. */}
        {tab === 'overview' && (overview.data ? <SiteOverview data={overview.data} onCheck={(c) => { setCheck(c); setTab('issues'); }} /> : <Loading />)}
        {tab === 'plan' && <ActionPlan key={`${waiting ? 'waiting' : latest?.id}`} siteId={id} />}
        {tab === 'issues' && <IssueList key={`${waiting ? 'waiting' : latest?.id}-${check}`} siteId={id} checkId={check || undefined} onClearCheck={() => setCheck('')} />}
        {tab === 'keywords' && <KeywordsView site={s} />}
        {(tab === 'backlinks' || tab === 'competitors') && <ResearchView key={tab} site={s} kind={tab} />}
        {tab === 'pages' && (
          <Panel title="Crawled pages" note="From the latest audit">
            <DataTable file={`${s.name}-crawl.csv`} head={['Address', 'Status', 'Title', 'Words', 'Links in', 'Links out', 'Depth', 'Images without alt']}
              rows={(overview.data?.pages?.items ?? []).map((p) => [p.url, p.status, p.title, p.word_count, p.inlinks, p.outlinks, p.depth, p.images_missing_alt])} />
          </Panel>
        )}
        {tab === 'opportunities' && <OpportunitiesView siteId={id} />}
        {tab === 'graph' && (overview.data?.pages?.graph ? <Graph graph={overview.data.pages.graph} /> : <div className="panel"><Empty>Run an audit to draw the map of this website.</Empty></div>)}
        {tab === 'links' && (
          <Panel title="Pages that could link to each other" note="A page few others link to, and a page that already mentions its subject. Add a link only where it helps the reader.">
            {!overview.data?.pages?.linkIdeas ? <Empty>Run an audit to get suggestions.</Empty>
              : overview.data.pages.linkIdeas.length === 0 ? <Empty>No suggestions from the latest audit.</Empty>
                : <DataTable file={`${s.name}-link-ideas.csv`} head={['Add a link on this page', 'To this page', 'Where it says', 'Links to it now']}
                    rows={overview.data.pages.linkIdeas.map((i) => [i.source, i.target, i.phrase, i.inlinks])} />}
          </Panel>
        )}
        {tab === 'audits' && (
          <div className="panel overflow-x-auto">
            {!audits.data?.length ? <Empty>No audits yet.</Empty> : (
              <table className="sheet">
                <thead><tr><th>Date</th><th>Result</th><th>Pages</th><th>Findings</th><th>Resolved</th></tr></thead>
                <tbody>{audits.data.map((a) => (
                  <tr key={a.id}>
                    <td>{date(a.createdAt)}</td>
                    <td>{a.status === 'failed' ? <span className="text-danger">{a.error}</span> : a.status === 'done' ? (a.complete ? 'Complete' : 'Part of the site') : a.status}</td>
                    <td>{a.pagesChecked ?? '—'}</td><td>{a.found ?? '—'}</td><td>{a.resolved ?? '—'}</td>
                  </tr>
                ))}</tbody>
              </table>
            )}
          </div>
        )}
        {(tab === 'search' || tab === 'traffic' || tab === 'speed') && <SiteDataView key={tab} site={s} source={tab} />}
        {tab === 'search' && <BingPanel site={s} />}
        {tab === 'settings' && isAdmin && (
          <>
            <Panel title="Settings"><SiteForm site={s} onSaved={() => void reloadSite()} /></Panel>
            <Button tone="danger" onClick={() => {
              if (window.confirm(`Remove ${s.name} with all its audits, issues and history? This cannot be undone.`)) {
                void action.run(async () => { await api(`/sites/${id}`, { method: 'DELETE' }); router.replace('/'); });
              }
            }}>Remove website</Button>
          </>
        )}
      </div>
    </>
  );
}
