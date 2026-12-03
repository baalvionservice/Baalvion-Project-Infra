'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api/client';
import type { Workspace } from '@/lib/workspaces';
import { WorkspaceGate } from '@/components/content/workspace-gate';
import { Table, Td } from '@/components/admin/table';
import { EmptyState, ErrorState, LoadingState, Notice, PageHeader, Select, Stat } from '@/components/ui';

const FIGURES = ['views', 'reach', 'likes', 'comments', 'shares', 'saves', 'clicks'] as const;
type Figure = (typeof FIGURES)[number];

interface Report {
  accounts: { platform: string; name: string; handle: string; status: string; followers: number | null; change: number | null }[];
  posts: ({ postId: string; title: string; platform: string; publishedAt: string; url: string | null; fetchedAt: string | null } & Record<Figure, number | null>)[];
  provides: Record<string, { posts: boolean; followers: boolean }>;
}

// A dash means the platform did not give the figure. It is never shown as zero.
const show = (n: number | null) => (n === null ? '—' : n.toLocaleString('en-IN'));
const title = (f: string) => f.charAt(0).toUpperCase() + f.slice(1);

function Analytics({ ws }: { ws: Workspace }) {
  const [days, setDays] = useState('30');
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<Report>(`/workspaces/${ws.id}/analytics?days=${days}`).then((r) => (r.ok ? (setData(r.data), setError(null)) : setError(r.error.message)));
  }, [ws.id, days]);

  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingState rows={4} />;
  const silent = [...new Set(data.posts.map((p) => p.platform))].filter((p) => !data.provides[p]?.posts);

  return (
    <>
      <div className="mb-6">
        <Select aria-label="Period" value={days} onChange={(e) => setDays(e.target.value)} className="w-44"><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></Select>
      </div>
      {!data.accounts.length && !data.posts.length ? (
        <EmptyState title="Nothing to report yet" body="Figures appear once a connected account has published posts. Posts you publish by hand have no figures here." />
      ) : (
        <>
          {data.accounts.length > 0 && (
            <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.accounts.map((a) => (
                <Stat key={`${a.platform}-${a.handle}`} label={`${a.name} · @${a.handle}`} value={show(a.followers)}
                  hint={a.status !== 'connected' ? 'Reconnect this account to update.' : a.followers === null ? 'No follower count from this platform yet.' : a.change === null ? 'followers' : `followers, ${a.change >= 0 ? '+' : ''}${a.change.toLocaleString('en-IN')} in this period`} />
              ))}
            </div>
          )}
          {silent.length > 0 && <div className="mb-4"><Notice>Post figures are not available to us for: {silent.join(', ')}.</Notice></div>}
          <Table head={['Post', 'Platform', ...FIGURES.map(title), 'Updated']} empty={!data.posts.length}>
            {data.posts.map((p) => (
              <tr key={`${p.postId}-${p.platform}`}>
                <Td><Link href={`/dashboard/social/posts/${p.postId}`} className="underline underline-offset-4">{p.title}</Link>{p.url && <a href={p.url} target="_blank" rel="noreferrer" className="ml-2 text-xs text-accent underline">View</a>}</Td>
                <Td className="capitalize">{p.platform}</Td>
                {FIGURES.map((f) => <Td key={f} className="tabular-nums">{show(p[f])}</Td>)}
                <Td className="whitespace-nowrap text-muted">{p.fetchedAt ? new Date(p.fetchedAt).toLocaleDateString('en-IN') : '—'}</Td>
              </tr>
            ))}
          </Table>
          <p className="mt-3 text-xs text-muted">Figures come from each platform and can lag by up to two days. A dash means the platform did not give that figure.</p>
        </>
      )}
    </>
  );
}

export default function AnalyticsPage() {
  return (
    <>
      <PageHeader eyebrow="Social studio" title="Analytics" description="What your published posts and connected accounts report." />
      <WorkspaceGate>{(ws) => <Analytics ws={ws} />}</WorkspaceGate>
    </>
  );
}
