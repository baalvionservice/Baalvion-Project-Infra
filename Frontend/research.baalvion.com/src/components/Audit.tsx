'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { authed } from '@/lib/auth';

interface Finding { id: string; tone: 'good' | 'warn' | 'info'; title: string; text: string }
interface Audit {
  channels: { id: number; title: string }[]; selected: { id: number; title: string; last_synced_at: string | null } | null; findings: Finding[];
  basis: { analytics_days: number; public_videos: number; public_checked_at: string | null } | null;
}

const label = { good: 'Good', warn: 'Watch', info: 'Note' } as const;

/** Rule-based audit of a connected channel. Every finding repeats the real numbers it used; none of them predicts results. */
export function ChannelAudit() {
  const [pick, setPick] = useState<number | null>(null);
  const [data, setData] = useState<Audit | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true; setData(null); setError('');
    authed<Audit>(`/api/account/audit${pick ? `?connection=${pick}` : ''}`).then((d) => { if (live) setData(d); }, () => { if (live) setError('Could not load the audit. Try again in a moment.'); });
    return () => { live = false; };
  }, [pick]);
  return (
    <div className="dash">
      <header className="dhero"><div>
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true"> › </span><span>Channel audit</span></nav>
        <h1>Channel audit</h1>
        <p className="muted">Fixed rules applied to your own YouTube Analytics numbers and, where we hold them, your recent public videos. It reports what happened; it does not predict results. For an AI-written review of a channel, use <Link href="/ai">AI help</Link>.</p>
      </div>
        {data && data.channels.length > 1 && <div className="dhero-actions"><select aria-label="Channel" value={data.selected?.id ?? ''} onChange={(e) => setPick(Number(e.target.value))}>{data.channels.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></div>}
      </header>
      {error && <p className="dempty" role="alert">{error}</p>}
      {!data && !error && <div className="skeleton" style={{ height: 220 }} />}
      {data && !data.selected && <div className="dempty"><p>Nothing found. Connect your YouTube channel to audit it.</p><Link href="/channels" className="btn btn-primary">Connect YouTube</Link></div>}
      {data?.selected && (
        <>
          <p className="muted">{data.selected.title} · {data.basis?.analytics_days ?? 0} days of analytics{data.basis && data.basis.public_videos > 0 ? ` · ${data.basis.public_videos} recent public videos` : ''}{data.selected.last_synced_at ? ` · synced ${new Date(data.selected.last_synced_at).toLocaleDateString('en-GB')}` : ' · not synced yet'}</p>
          <section className="dcard">
            <ul className="audit-list">{data.findings.map((f) => (
              <li key={f.id} className={`audit-${f.tone}`}><strong>{label[f.tone]}: {f.title}.</strong> {f.text}</li>))}</ul>
          </section>
        </>
      )}
    </div>
  );
}
