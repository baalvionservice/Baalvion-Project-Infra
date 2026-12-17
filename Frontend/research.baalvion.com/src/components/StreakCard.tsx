'use client';

import { useEffect, useState } from 'react';
import { authed } from '@/lib/auth';

interface Streak { current: number; longest: number; visited_today: boolean; last7: { day: string; visited: boolean }[] }

// Days in a row the person has opened the site, counted by the server. Opening the page records today's visit.
export function StreakCard() {
  const [s, setS] = useState<Streak | null>(null);
  useEffect(() => { authed<Streak>('/api/account/visit', { method: 'POST' }).then(setS, () => setS(null)); }, []);
  if (!s) return null;
  const days = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  return (
    <section className="dcard ch-streak" aria-label="Visit streak">
      <header><h2>{s.current} day{s.current === 1 ? '' : 's'} in a row</h2></header>
      <ul className="ch-dots" aria-label="Last 7 days">
        {s.last7.map((d) => <li key={d.day} className={d.visited ? 'is-on' : ''} title={d.day}><span className="sr-only">{d.day}: {d.visited ? 'visited' : 'not visited'}</span><span aria-hidden="true">{days[new Date(`${d.day}T00:00:00Z`).getUTCDay()]}</span></li>)}
      </ul>
      <p className="note">{s.current <= 1 ? 'Come back tomorrow to start a streak.' : `Your longest in the last 90 days is ${s.longest}.`} Days are counted in UTC.</p>
    </section>
  );
}
