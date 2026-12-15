import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { site } from '@/config/site';
import { weeklyOnServer, type WeeklyVideo } from '@/lib/api';
import { BIG_MARKETS } from '@/content/trendCategories';
import { COUNTRIES } from '@/lib/countries';
import { fmtDate, plural, short } from '@/lib/format';

export const metadata: Metadata = {
  title: 'Fastest-growing YouTube videos this week',
  description: 'The YouTube videos that gained the most views per hour this week on YouTube’s most-popular lists, worldwide and in the 14 biggest countries. Built from hourly lists, updated daily.',
  alternates: { canonical: '/trending/weekly' },
};

const Row = ({ v, n }: { v: WeeklyVideo; n: number }) => (
  <li className="trend-row">
    <span className="trend-rank">{n}</span>
    <a className="trend-thumb" href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noopener noreferrer" aria-label={`Watch ${v.title} on YouTube`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/mqdefault.jpg`} alt="" loading={n > 6 ? 'lazy' : 'eager'} width={320} height={180} />
    </a>
    <div className="trend-body">
      <a className="trend-title" href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noopener noreferrer">{v.title}</a>
      <div className="trend-meta">{v.channel} · gained {short(v.gained)} views over {v.hours} hours · on the lists in {plural(v.seen_in, 'country', 'countries')}</div>
    </div>
    <div className="trend-nums"><b className="hot">{short(v.per_hour)}</b><span>views / hour</span><b>{short(v.views)}</b><span>total views</span></div>
  </li>
);

export default async function Weekly() {
  const data = await weeklyOnServer();
  const ready = !!data && data.world.length > 0;
  const big = COUNTRIES.filter((c) => BIG_MARKETS.includes(c.code));

  return (
    <div className="wrap page-top" style={{ paddingBottom: 96 }}>
      <span className="kicker">This week</span>
      <h1 style={{ fontSize: 'clamp(32px, 5vw, 52px)', marginTop: 10, letterSpacing: '-0.04em' }}>Fastest-growing YouTube videos this week</h1>
      <p className="lede" style={{ marginTop: 14, color: 'var(--muted)', fontSize: 18, maxWidth: 680 }}>
        Videos that gained the most views per hour while on YouTube’s most-popular lists. We read the list for every country every hour, then compare each video’s first and last reading.
      </p>
      {data?.from && data.to && <p className="trend-live"><span className="dot" aria-hidden />Built from {plural(data.lists, 'saved list')} between {fmtDate(data.from)} and {fmtDate(data.to)} <small>(refreshed daily)</small></p>}

      {!ready ? (
        <div className="alert warn" role="status" style={{ marginTop: 40 }}>
          <Icon name="alert" />
          <div><b>This week’s list is still being collected</b><p>A video needs to appear on the lists at least 12 hours apart before we can show how fast it grew, so the first results appear after a day or two of hourly readings. Nothing here is estimated in the meantime. See what is trending right now in <Link href="/trending/united-states">the United States</Link>.</p></div>
        </div>
      ) : (
        <>
          <h2 className="h4">Worldwide: top {data.world.length}</h2>
          <ol className="trend-list">{data.world.map((v, i) => <Row key={v.id} v={v} n={i + 1} />)}</ol>

          {big.map((c) => {
            const list = data.regions[c.code] ?? [];
            if (list.length < 3) return null;
            return (
              <section key={c.code} aria-labelledby={`r-${c.code}`}>
                <h2 className="h4" id={`r-${c.code}`}>{c.name}</h2>
                <ol className="trend-list">{list.slice(0, 5).map((v, i) => <Row key={v.id} v={v} n={i + 1} />)}</ol>
                <p className="note" style={{ marginTop: 10 }}><Link href={`/trending/${c.slug}`}>Trending in {c.name} right now</Link></p>
              </section>
            );
          })}
          <p className="note" style={{ marginTop: 22 }}>{data.note} Data from the YouTube API.</p>
        </>
      )}

      <div className="card" style={{ marginTop: 56, display: 'flex', gap: 24, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div><h3 style={{ margin: 0 }}>Turn a trend into a plan</h3><p style={{ marginTop: 6 }}>Search any keyword to see whether a small channel can win it.</p></div>
        <Link href="/explore" className="btn btn-primary btn-lg">Explore a keyword <Icon name="arrow" size={18} /></Link>
      </div>
      <p className="note" style={{ marginTop: 16 }}>{site.name} is not affiliated with YouTube.</p>
    </div>
  );
}
