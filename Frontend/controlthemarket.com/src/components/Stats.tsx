import type { Stats } from '@/lib/public';
import { count, day, PLATFORM_NAMES } from '@/lib/site';

export function NetworkStats({ stats }: { stats: Stats | null }) {
  if (!stats) return <p className="note warn">Network figures are temporarily unavailable.</p>;
  return (
    <section className="card" aria-label="Network figures">
      <div className="total">
        <p className="muted">All-time verified video views</p>
        <div className="big">{count(stats.views)}</div>
        <p className="muted small">
          {stats.updated_at
            ? `Platform-reported views checked by our team, ${day(stats.since!)} to ${day(stats.updated_at)}. These are views, not unique people.`
            : 'No campaign views have been verified yet. Figures appear here as campaigns run.'}
        </p>
      </div>
      {stats.platforms.length > 0 && (
        <div className="grid">
          {stats.platforms.map((p) => (
            <div className="card" key={p.platform}>
              <div className="muted">{PLATFORM_NAMES[p.platform]} views</div>
              <div className="figure">{count(p.views)}</div>
            </div>
          ))}
        </div>
      )}
      <dl className="stats">
        <div><dt>Registered creators</dt><dd>{count(stats.registered_creators)}</dd></div>
        <div><dt>Active campaigns</dt><dd>{count(stats.active_campaigns)}</dd></div>
        <div><dt>Completed campaigns</dt><dd>{count(stats.completed_campaigns)}</dd></div>
        <div><dt>Videos with verified views</dt><dd>{count(stats.videos)}</dd></div>
      </dl>
    </section>
  );
}
