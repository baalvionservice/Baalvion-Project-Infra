import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { site } from '@/config/site';
import { trendingOnServer } from '@/lib/api';
import { COUNTRIES, countryBySlug } from '@/lib/countries';
import { ageText, plural, short } from '@/lib/format';
import { trendFacts } from '@/lib/trendSummary';

type Params = { country: string };
type Search = { category?: string };

// Shown as quick links; every other country has its page too.
const POPULAR = ['US', 'IN', 'GB', 'CA', 'AU', 'DE', 'FR', 'ES', 'BR', 'MX', 'ID', 'PH', 'JP', 'KR'];
// YouTube's own category numbers for its most-popular chart.
const CATEGORIES: [string, string][] = [['', 'All'], ['10', 'Music'], ['20', 'Gaming'], ['24', 'Entertainment'], ['25', 'News'], ['17', 'Sports'], ['28', 'Science and tech'], ['27', 'Education'], ['1', 'Film'], ['23', 'Comedy'], ['22', 'People and blogs']];

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const c = countryBySlug((await params).country);
  if (!c) return {};
  return {
    title: `Trending on YouTube in ${c.name} today`,
    description: `The 50 most-watched videos on YouTube in ${c.name} right now, with views per hour and the hashtags they share. Checked from YouTube every hour.`,
    alternates: { canonical: `/trending/${c.slug}` },
  };
}

const length = (s?: number) => (!s ? '' : s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
const posted = (iso?: string) => (iso ? ageText(Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000))) : '');

export default async function Trending({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Search> }) {
  const c = countryBySlug((await params).country);
  if (!c) notFound();
  const wanted = (await searchParams).category ?? '';
  const category = CATEGORIES.some(([id]) => id === wanted) ? wanted : '';
  const data = await trendingOnServer(c.code, category);
  const label = CATEGORIES.find(([id]) => id === category)?.[1] ?? 'All';
  const hashtags = data ? [...new Set(data.tags.map((t) => t.tag.replace(/\s+/g, '')))].slice(0, 10).map((t) => `#${t}`).join(' ') : '';
  const minutes = data ? Math.max(0, Math.round((Date.now() - Date.parse(data.taken_at)) / 60_000)) : 0;
  const summary = data ? trendFacts(c.name, data.items) : null;
  const href = (code: string, id: string) => `/trending/${code}${id ? `?category=${id}` : ''}`;

  return (
    <div className="wrap page-top" style={{ paddingBottom: 96 }}>
      {data && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          '@context': 'https://schema.org', '@type': 'ItemList', name: `Trending on YouTube in ${c.name}`, dateModified: data.taken_at,
          itemListElement: data.items.slice(0, 20).map((v) => ({ '@type': 'ListItem', position: v.rank, url: `https://www.youtube.com/watch?v=${v.id}`, name: v.title })),
        }).replace(/</g, '\\u003c') }} />
      )}
      <span className="kicker">Trending now</span>
      <h1 style={{ fontSize: 'clamp(32px, 5vw, 52px)', marginTop: 10, letterSpacing: '-0.04em' }}>Trending on YouTube in {c.name}</h1>
      <p className="lede" style={{ marginTop: 14, color: 'var(--muted)', fontSize: 18, maxWidth: 680 }}>
        YouTube’s own most-popular chart for {c.name}: the top 50 videos, how fast each is gaining views, and the hashtags they share.
      </p>
      {data && (
        <p className="trend-live"><span className="dot" aria-hidden />Checked from YouTube {ageText(minutes)} <small>({new Date(data.taken_at).toUTCString()})</small></p>
      )}

      <nav aria-label="Countries" className="chips" style={{ marginTop: 22 }}>
        {COUNTRIES.filter((x) => POPULAR.includes(x.code) || x.code === c.code).map((x) => (
          <Link key={x.code} href={href(x.slug, category)} className="chip" aria-current={x.code === c.code ? 'page' : undefined}
            style={x.code === c.code ? { background: 'var(--brand)', color: 'var(--on-brand)' } : undefined}>{x.name}</Link>
        ))}
      </nav>
      <nav aria-label="Category" className="chips" style={{ marginTop: 10 }}>
        {CATEGORIES.map(([id, name]) => (
          <Link key={id || 'all'} href={href(c.slug, id)} className="chip" aria-current={id === category ? 'page' : undefined}
            style={id === category ? { background: 'var(--ink)', color: '#fff', borderColor: 'var(--ink)' } : undefined}>{name}</Link>
        ))}
      </nav>

      {!data ? (
        <div className="alert warn" role="alert" style={{ marginTop: 40 }}>
          <Icon name="alert" /><div><b>The {category ? `${label} ` : ''}trending list is not available right now</b><p>{category ? `YouTube does not publish a ${label} chart for every country. Try All, or another country.` : 'Please try again in a few minutes.'}</p></div>
        </div>
      ) : (
        <>
          {summary && (
            <section aria-labelledby="today" className="trend-sum">
              <h2 className="h4" id="today" style={{ marginTop: 0 }}>Today in {c.name}</h2>
              <p>{summary.intro}</p>
              <dl>{summary.facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.text}</dd></div>)}</dl>
            </section>
          )}
          <h2 className="h4">Tags and hashtags most used in the list</h2>
          <div className="chips">{data.tags.map((t) => <span key={t.tag} className="chip">{t.tag}<small>{plural(t.videos, 'video')}</small></span>)}</div>
          {hashtags && <p className="note" style={{ marginTop: 14 }}>{hashtags}</p>}

          <h2 className="h4">{category ? `${label}: ` : ''}Top {data.items.length} videos</h2>
          <ol className="trend-list">
            {data.items.map((v) => (
              <li key={v.id} className="trend-row">
                <span className="trend-rank">{v.rank}</span>
                <a className="trend-thumb" href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noopener noreferrer" aria-label={`Watch ${v.title} on YouTube`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/mqdefault.jpg`} alt="" loading={v.rank > 6 ? 'lazy' : 'eager'} width={320} height={180} />
                  {v.seconds ? <span className="trend-len">{length(v.seconds)}</span> : null}
                </a>
                <div className="trend-body">
                  <a className="trend-title" href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noopener noreferrer">{v.title}</a>
                  <div className="trend-meta">{v.channel}{v.published ? ` · posted ${posted(v.published)}` : ''}</div>
                  {v.hashtags.length > 0 && <div className="trend-tags">{v.hashtags.map((h) => `#${h}`).join(' ')}</div>}
                </div>
                <div className="trend-nums">
                  <b>{short(v.views)}</b><span>views</span>
                  {v.views_per_hour ? <><b className="hot">{short(v.views_per_hour)}</b><span>per hour</span></> : null}
                </div>
              </li>
            ))}
          </ol>
          <p className="note" style={{ marginTop: 22 }}>{data.note} Views per hour is total views divided by hours since posting, an average and not a live count. Data from the YouTube API.</p>
        </>
      )}

      <div className="card" style={{ marginTop: 56, display: 'flex', gap: 24, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div><h3 style={{ margin: 0 }}>Turn a trend into a plan</h3><p style={{ marginTop: 6 }}>Search any keyword to see whether a small channel can win it in {c.name}.</p></div>
        <Link href={`/explore?country=${c.code}`} className="btn btn-primary btn-lg">Explore a keyword <Icon name="arrow" size={18} /></Link>
      </div>
      <p className="note" style={{ marginTop: 16 }}>{site.name} is not affiliated with YouTube.</p>
    </div>
  );
}
