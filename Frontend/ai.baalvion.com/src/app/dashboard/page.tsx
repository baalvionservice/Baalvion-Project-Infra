'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, AudioLines, Box, Clapperboard, ImageIcon } from 'lucide-react';
import { api } from '@/lib/api/client';
import { bff } from '@/lib/auth/session';
import { useIdentity } from '@/lib/auth/identity';
import type { Credits, Job } from '@/lib/types';
import { credits as fmtCredits, date, relativeTime } from '@/lib/format';
import { BarChart, Badge, ButtonLink, EmptyState, ErrorState, LoadingState, Notice, PageHeader, Stat, useToast } from '@/components/ui';

interface Overview { credits: Credits; recent: Job[]; stats: { succeeded: number; active: number; credits_30d: number; images: number; videos: number; audio: number; models3d: number } }

const QUICK = [
  { href: '/create/image', label: 'Image', icon: ImageIcon }, { href: '/create/video', label: 'Video', icon: Clapperboard },
  { href: '/create/audio', label: 'Audio', icon: AudioLines }, { href: '/create/3d', label: '3D', icon: Box },
];

export default function DashboardHome() {
  const { me, email } = useIdentity();
  const toast = useToast();
  const welcome = useSearchParams().get('welcome');
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<{ day: string; generations: number; credits: number }[] | null>(null);

  useEffect(() => { api.get<Overview>('/me/overview').then((r) => (r.ok ? setData(r.data) : setError(r.error.message))); }, []);
  useEffect(() => { api.get<{ day: string; generations: number; credits: number }[]>('/me/usage?days=30').then((r) => r.ok && setUsage(r.data)); }, []);

  const resend = async () => {
    const r = await bff('/auth/resend-verification', {});
    toast(r.ok ? 'ok' : 'error', r.ok ? 'Verification email sent.' : r.message ?? 'Could not send the email.');
  };

  return (
    <>
      <PageHeader eyebrow="Overview" title={welcome ? 'Welcome to Baalvion AI' : 'Your studio'} description={email ?? undefined} actions={<ButtonLink href="/create">New generation</ButtonLink>} />
      {me?.emailVerified === false && (
        <div className="mb-6"><Notice tone="warn">Verify your email address to start generating and to receive your free monthly credits. <button type="button" onClick={resend} className="font-medium underline underline-offset-2">Resend verification email</button></Notice></div>
      )}
      {error ? <ErrorState message={error} /> : !data ? <LoadingState rows={4} /> : (
        <div className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Available credits" value={data.credits.available.toLocaleString('en-IN')} hint={data.credits.held ? `${data.credits.held} held by running jobs` : data.credits.nextExpiry ? `Some expire ${date(data.credits.nextExpiry)}` : undefined} />
            <Stat label="Plan" value={me?.subscription.planName ?? 'Free'} hint={me?.subscription.cancelAtPeriodEnd ? 'Ends at period end' : undefined} />
            <Stat label="Spent last 30 days" value={fmtCredits(data.stats.credits_30d)} />
            <Stat label="Finished generations" value={data.stats.succeeded.toLocaleString('en-IN')} hint={`${data.stats.images} images · ${data.stats.videos} videos · ${data.stats.audio} audio · ${data.stats.models3d} 3D`} />
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            {QUICK.map((q) => (
              <Link key={q.href} href={q.href} className="card flex items-center gap-3 p-4 transition-colors hover:border-accent/50">
                <q.icon className="h-5 w-5 text-accent" aria-hidden /><span className="text-sm font-medium">{q.label}</span><ArrowRight className="ml-auto h-4 w-4 text-muted" />
              </Link>
            ))}
          </div>

          {usage && (
            <div className="card p-5">
              <BarChart label="Credits used per day" data={usage.map((u) => ({ day: u.day, value: u.credits }))} format={(n) => `${n.toLocaleString('en-IN')} credits`} />
            </div>
          )}

          <section>
            <div className="mb-3 flex items-center justify-between"><h2 className="heading text-lg">Recent generations</h2><Link href="/dashboard/history" className="text-sm text-muted hover:text-foreground">See all</Link></div>
            {data.recent.length === 0 ? <EmptyState title="No generations yet" body="Your first result will show up here." action={<ButtonLink href="/create" size="sm">Create something</ButtonLink>} /> : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {data.recent.map((j) => {
                  const o = j.outputs[0];
                  return (
                    <Link key={j.id} href={`/dashboard/history?job=${j.id}`} className="card overflow-hidden transition-colors hover:border-line-strong">
                      <div className="grid aspect-[4/3] place-items-center bg-surface-2">
                        {o?.kind === 'image' && o.url ? <img src={o.url} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="text-xs capitalize text-muted">{j.status === 'succeeded' ? (o?.kind ?? j.category) : j.status}</span>}
                      </div>
                      <div className="flex items-center justify-between gap-2 p-3 text-xs">
                        <span className="truncate font-medium">{j.model.name}</span>
                        {j.status === 'failed' ? <Badge tone="danger">Failed</Badge> : <span className="shrink-0 text-muted">{relativeTime(j.createdAt)}</span>}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
