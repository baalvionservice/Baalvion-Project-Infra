import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { site } from '@/config/site';
import { trendingOnServer } from '@/lib/api';
import { COUNTRIES, countryBySlug } from '@/lib/countries';
import { plural, short } from '@/lib/format';

// Built the first time someone asks, then refreshed at most once an hour (the service saves it for an hour too).
export const revalidate = 3600;
export const dynamicParams = true;
export const generateStaticParams = () => [];

type Params = { country: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const c = countryBySlug((await params).country);
  if (!c) return {};
  return {
    title: `Trending on YouTube in ${c.name} today`,
    description: `The most-watched videos on YouTube in ${c.name} right now, and the tags and hashtags they share. Updated hourly.`,
    alternates: { canonical: `/trending/${c.slug}` },
  };
}

export default async function Trending({ params }: { params: Promise<Params> }) {
  const c = countryBySlug((await params).country);
  if (!c) notFound();
  const data = await trendingOnServer(c.code);
  const hashtags = data ? [...new Set(data.tags.map((t) => t.tag.replace(/\s+/g, '')))].slice(0, 10).map((t) => `#${t}`).join(' ') : '';

  return (
    <div className="wrap page-top" style={{ paddingBottom: 96 }}>
      <span className="kicker">Trending now</span>
      <h1 style={{ fontSize: 'clamp(32px, 5vw, 52px)', marginTop: 10, letterSpacing: '-0.04em' }}>Trending on YouTube in {c.name}</h1>
      <p className="lede" style={{ marginTop: 14, color: 'var(--muted)', fontSize: 18, maxWidth: 640 }}>
        YouTube’s own most-popular list for {c.name}, with the tags and hashtags that appear most. Refreshed at most once an hour.
      </p>

      <nav aria-label="Countries" className="chips" style={{ marginTop: 26 }}>
        {COUNTRIES.slice(0, 14).map((x) => (
          <Link key={x.code} href={`/trending/${x.slug}`} className="chip" aria-current={x.code === c.code ? 'page' : undefined}
            style={x.code === c.code ? { background: 'var(--brand)', color: 'var(--on-brand)' } : undefined}>{x.name}</Link>
        ))}
      </nav>

      {!data ? (
        <div className="alert warn" role="alert" style={{ marginTop: 40 }}>
          <Icon name="alert" /><div><b>The trending list is not available right now</b><p>Please try again in a few minutes.</p></div>
        </div>
      ) : (
        <>
          <h2 className="h4">Tags and hashtags most used in the list</h2>
          <div className="chips">{data.tags.map((t) => <span key={t.tag} className="chip">{t.tag}<small>{plural(t.videos, 'video')}</small></span>)}</div>
          {hashtags && <p className="note" style={{ marginTop: 14 }}>{hashtags}</p>}

          <h2 className="h4">The list</h2>
          <div className="table-wrap">
            <table>
              <thead><tr><th>#</th><th>Video</th><th>Channel</th><th className="num">Views</th><th>Hashtags</th></tr></thead>
              <tbody>
                {data.items.map((v) => (
                  <tr key={v.id}>
                    <td>{v.rank}</td>
                    <td><a href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noopener noreferrer">{v.title}</a></td>
                    <td>{v.channel}</td>
                    <td className="num">{short(v.views)}</td>
                    <td className="note">{v.hashtags.map((h) => `#${h}`).join(' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="note" style={{ marginTop: 22 }}>{data.note} Checked {new Date(data.taken_at).toUTCString()}. Data from the YouTube API.</p>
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
