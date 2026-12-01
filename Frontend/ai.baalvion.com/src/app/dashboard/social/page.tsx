'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CalendarDays, Megaphone, Plus } from 'lucide-react';
import { api, qs } from '@/lib/api/client';
import { STATUS_LABEL, STATUS_TONE, type Platform, type Post, type PostStatus } from '@/lib/studio-types';
import { canWrite, type Workspace } from '@/lib/workspaces';
import { relativeTime } from '@/lib/format';
import { WorkspaceGate } from '@/components/content/workspace-gate';
import { FilePreview } from '@/components/content/file-preview';
import { Badge, ButtonLink, EmptyState, ErrorState, Input, LoadingState, Notice, PageHeader, Select, cn } from '@/components/ui';

const TABS: ('' | PostStatus)[] = ['', 'draft', 'scheduled', 'due', 'published', 'failed'];

function Posts({ ws }: { ws: Workspace }) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [status, setStatus] = useState<'' | PostStatus>('');
  const [platform, setPlatform] = useState('');
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { api.get<Platform[]>(`/workspaces/${ws.id}/platforms`).then((r) => r.ok && setPlatforms(r.data)); }, [ws.id]);
  useEffect(() => {
    const t = setTimeout(() => {
      api.get<Post[]>(`/workspaces/${ws.id}/posts${qs({ status, platform, q })}`).then((r) => (r.ok ? setPosts(r.data) : setError(r.error.message)));
    }, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [ws.id, status, platform, q]);

  const name = (id: string) => platforms.find((p) => p.id === id)?.name ?? id;
  const filtered = status || platform || q;

  return (
    <>
      <PageHeader eyebrow="Social studio" title="Posts" description="Draft once, prepare for each platform, and keep track of what has gone out."
        actions={<><ButtonLink href="/dashboard/social/calendar" variant="secondary"><CalendarDays className="h-4 w-4" /> Calendar</ButtonLink>{canWrite(ws) && <ButtonLink href="/dashboard/social/posts/new"><Plus className="h-4 w-4" /> New post</ButtonLink>}</>} />
      <Notice>Social accounts are not connected yet. Posts are prepared and scheduled here; you publish them yourself when they fall due.</Notice>
      <div className="my-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1" role="tablist">
          {TABS.map((t) => <button key={t || 'all'} type="button" role="tab" aria-selected={status === t} onClick={() => { setPosts(null); setStatus(t); }} className={cn('focus-ring border px-3 py-1.5 text-sm', status === t ? 'border-foreground bg-foreground text-ground' : 'border-line hover:bg-surface-2')}>{t ? STATUS_LABEL[t] : 'All'}</button>)}
        </div>
        <Select aria-label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value)} className="h-9 w-40">
          <option value="">Any platform</option>{platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <Input aria-label="Search posts" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} className="h-9 w-full sm:w-48" />
      </div>
      {error ? <ErrorState message={error} /> : !posts ? <LoadingState rows={3} /> : posts.length === 0 ? (
        <EmptyState icon={<Megaphone className="h-5 w-5" />} title={filtered ? 'Nothing matches' : 'No posts yet'} body={filtered ? 'Try another filter.' : 'Write a caption, add media from your library and choose where it should go.'}
          action={!filtered && canWrite(ws) ? <ButtonLink href="/dashboard/social/posts/new" size="sm">Write your first post</ButtonLink> : undefined} />
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {posts.map((p) => (
            <li key={p.id}>
              <Link href={`/dashboard/social/posts/${p.id}`} className="focus-ring flex items-center gap-4 py-3 hover:bg-surface-2">
                <div className="h-16 w-16 shrink-0 overflow-hidden border border-line bg-surface-2">{p.media[0] ? <FilePreview file={p.media[0]} /> : null}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{p.title}</p>
                  <p className="truncate text-sm text-muted">{p.body || 'No caption yet'}</p>
                  <p className="mt-0.5 text-xs text-muted">{p.targets.map((t) => name(t.platform)).join(', ') || 'No platform chosen'} · {p.scheduledAt ? new Date(p.scheduledAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : `edited ${relativeTime(p.updatedAt)}`}</p>
                </div>
                <Badge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function SocialPage() {
  return <WorkspaceGate>{(ws) => <Posts ws={ws} />}</WorkspaceGate>;
}
