import { AGE_NAMES, GENDER_NAMES, RATE_NAMES, platformName, shares, short, type Audience, type Commercial, type Platform } from '@/lib/media/kit';

export interface Creator {
  id: number; display_name: string; channel_url: string; niche: string | null; country: string | null; bio: string | null;
  total_followers: number; platforms: Platform[]; audience: Audience; commercial: Commercial; figures_checked_at: string | null;
}

// Only ever a real https link: the address came from the creator.
const safe = (url: string) => (/^https?:\/\//i.test(url) ? url : undefined);

/** What a brand needs to choose: size, engagement, audience and starting prices. */
export function CreatorFacts({ creator: c }: { creator: Creator }) {
  const countries = (c.audience.countries ?? []).map((x) => `${x.code} ${x.percent}%`);
  const lines = [
    ['Audience', [...countries, ...(c.audience.languages ?? [])].join(', ')],
    ['Age', shares(c.audience.ages, AGE_NAMES).join(', ')],
    ['Gender', shares(c.audience.genders, GENDER_NAMES).join(', ')],
    ['Starting prices', RATE_NAMES.flatMap(([k, name]) => (c.commercial[k] != null ? [`${name} ${c.commercial.currency ?? ''} ${c.commercial[k]!.toLocaleString('en-US')}`] : [])).join(' · ')],
    ['Past brand work', c.commercial.brand_work ?? ''],
  ].filter(([, value]) => value);

  return (
    <div className="mt-2 text-sm">
      {c.platforms.length > 0 ? (
        <>
          <p><b className="text-lg">{short(c.total_followers)}</b> followers in total ·{' '}
            <span className={c.figures_checked_at ? 'font-semibold text-emerald-700' : 'text-amber-700'}>{c.figures_checked_at ? 'Figures checked by Baalvion' : 'Figures given by the creator, not yet checked'}</span></p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {c.platforms.map((p) => (
              <li key={p.url} className="rounded-lg border border-slate-200 p-3">
                <a href={safe(p.url)} target="_blank" rel="noopener noreferrer nofollow" className="font-bold text-primary underline">{platformName(p.platform)}{p.handle ? ` ${p.handle}` : ''}</a>
                <p><b>{short(p.followers)}</b> followers</p>
                <p className="text-slate-600">{[
                  p.engagement_rate != null && `${p.engagement_rate}% engagement`,
                  p.monthly_views != null && `${short(p.monthly_views)} views in 30 days`,
                  p.avg_views != null && `${short(p.avg_views)} views a post`,
                  p.posts_per_month != null && `${p.posts_per_month} posts a month`,
                ].filter(Boolean).join(' · ')}</p>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-slate-500">No media kit yet. <a href={safe(c.channel_url)} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-primary underline">{c.channel_url}</a></p>
      )}
      {lines.length > 0 && (
        <dl className="mt-2 space-y-0.5">
          {lines.map(([term, value]) => <div key={term}><dt className="inline text-slate-500">{term}: </dt><dd className="inline">{value}</dd></div>)}
        </dl>
      )}
    </div>
  );
}
