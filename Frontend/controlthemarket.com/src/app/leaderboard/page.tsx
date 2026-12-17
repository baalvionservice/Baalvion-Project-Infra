import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { meta } from '@/lib/meta';
import { publicData } from '@/lib/public';
import { count } from '@/lib/site';

export const revalidate = 60;
export const metadata = meta('Creator leaderboard', 'Creators who chose to be listed, ranked by views our team has checked.', '/leaderboard');

type Row = { handle: string; country: string; videos: number; views: number };
const regions = new Intl.DisplayNames(['en'], { type: 'region' });

export default async function Leaderboard({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const recent = (await searchParams).period === '30d';
  const rows = await publicData<Row[]>(`/leaderboard${recent ? '?period=30d' : ''}`);
  return (
    <Page trail={[['Leaderboard', '/leaderboard']]}>
      <section className="pricing-head">
        <p className="eyebrow-s">Leaderboard</p>
        <h1>Creators, ranked by <span className="grad">checked views</span></h1>
        <p className="lead">Only creators who chose to be listed appear here. Views count only after our team has checked them against the platform.</p>
        <p className="buttons">
          <Link href="/leaderboard" className={`btn ${recent ? '' : 'primary'}`}>All time</Link>
          <Link href="/leaderboard?period=30d" className={`btn ${recent ? 'primary' : ''}`}>Posts from the last 30 days</Link>
        </p>
      </section>
      {!rows && <p className="note warn">The leaderboard is temporarily unavailable.</p>}
      {rows && rows.length === 0 && (
        <p className="quiet center">Nobody is listed yet. Creators can join from their profile in the <a href="/creator">creator portal</a>.</p>
      )}
      {rows && rows.length > 0 && (
        <div className="table-wrap board"><table>
          <thead><tr><th>#</th><th>Creator</th><th>Country</th><th>Videos</th><th>Checked views</th></tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={r.handle}><td>{i + 1}</td><td><strong>@{r.handle}</strong></td><td>{regions.of(r.country) ?? r.country}</td><td>{count(r.videos)}</td><td><strong>{count(Number(r.views))}</strong></td></tr>
          ))}</tbody>
        </table></div>
      )}
    </Page>
  );
}
