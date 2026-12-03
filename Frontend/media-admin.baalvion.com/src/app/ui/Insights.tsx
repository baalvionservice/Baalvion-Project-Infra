import type { Health, Summary } from '@/lib/api';
import { Badge, label } from './kit';

const TITLES: Record<string, string> = { cases: 'Copyright cases', tickets: 'Support requests', briefs: 'Campaign briefs', payouts: 'Payout batches' };

/** One card per record type, with a bar for each status. */
export function Breakdowns({ summary }: { summary: Summary }) {
  return (
    <>
      {Object.entries(summary).map(([name, counts]) => {
        const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
        const total = entries.reduce((sum, [, n]) => sum + n, 0);
        const largest = entries[0]?.[1] ?? 0;
        const title = TITLES[name] ?? name[0].toUpperCase() + name.slice(1);
        return (
          <section key={name} className="card">
            <h2>{title} <span>{total.toLocaleString()}</span></h2>
            {total === 0 ? (
              <p className="muted">None yet.</p>
            ) : (
              <ul className="bars">
                {entries.map(([status, n]) => (
                  <li key={status} title={`${label(status)}: ${n.toLocaleString()} of ${total.toLocaleString()}`}>
                    <span className="name">{label(status)}</span>
                    <span className="track"><span className="fill" style={{ width: `${(n / largest) * 100}%` }} /></span>
                    <span className="value">{n.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </>
  );
}

export function SystemHealth({ health }: { health: Health }) {
  const minutes = Math.round(health.uptime_seconds / 60);
  return (
    <section className="card">
      <h2>System</h2>
      <ul className="facts">
        <li><span>database</span><Badge value={health.database} /></li>
        <li><span>running for</span><span>{minutes < 120 ? `${minutes} min` : `${Math.round(minutes / 60)} hours`}</span></li>
        <li><span>notices not sent</span><span>{health.notices_waiting.toLocaleString()}</span></li>
        {Object.entries(health.integrations).map(([name, value]) => (
          <li key={name}><span>{label(name)}</span><Badge value={value} /></li>
        ))}
      </ul>
    </section>
  );
}
