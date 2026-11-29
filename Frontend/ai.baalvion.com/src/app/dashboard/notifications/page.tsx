'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api/client';
import { useIdentity } from '@/lib/auth/identity';
import { relativeTime } from '@/lib/format';
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, cn } from '@/components/ui';

interface N { id: string; kind: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string }

export default function NotificationsPage() {
  const { refresh } = useIdentity();
  const [data, setData] = useState<{ unread: number; items: N[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => api.get<{ unread: number; items: N[] }>('/notifications').then((r) => (r.ok ? setData(r.data) : setError(r.error.message)));
  useEffect(() => { void load(); }, []);
  const readAll = async () => { await api.post('/notifications/read', { ids: 'all' }); void load(); void refresh(); };
  return (
    <>
      <PageHeader eyebrow="Notifications" title="Notifications" actions={data?.unread ? <Button variant="secondary" size="sm" onClick={readAll}>Mark all read</Button> : undefined} />
      {error ? <ErrorState message={error} /> : !data ? <LoadingState rows={3} /> : data.items.length === 0 ? <EmptyState title="All quiet" body="You will be told here when generations finish and credits arrive." /> : (
        <ul className="divide-y divide-line rounded-card border border-line">
          {data.items.map((n) => {
            const inner = (
              <div className="flex items-start gap-3 px-4 py-3">
                <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-accent')} aria-hidden />
                <div className="flex-1"><p className="text-sm font-medium">{n.title}</p>{n.body && <p className="text-sm text-muted">{n.body}</p>}</div>
                <span className="shrink-0 text-xs text-muted">{relativeTime(n.createdAt)}</span>
              </div>
            );
            return <li key={n.id}>{n.link ? <Link href={n.link} className="block hover:bg-surface">{inner}</Link> : inner}</li>;
          })}
        </ul>
      )}
    </>
  );
}
